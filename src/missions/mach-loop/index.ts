import * as THREE from 'three';
import { readBytes } from '../../core/bytes.ts';
import { on } from '../../core/events.ts';
import { wrapA } from '../../core/math.js';
import { camera, scene } from '../../core/stage.js';
import { pose, state } from '../../core/state.js';
import type { Mission, World } from '../../core/types.ts';
import { run } from '../../scoring/run.js';
import { TOUCH } from '../../core/device.js';
import { Region } from '../../geography/region.ts';
import { Bridges } from '../../terrain/bridges.ts';
import { Cuttings } from '../../terrain/cuttings.ts';
import { Land } from '../../terrain/land.ts';
import { builtUp, onRoad, readHomes } from '../../terrain/homes.ts';
import { readLines, Roads } from '../../terrain/roads.ts';
import { Village } from '../../terrain/village.ts';
import { loadPhotos } from '../../terrain/photos.ts';
import { Survey } from '../../terrain/survey.ts';
import { PLOT, Woods } from '../../terrain/woods.ts';
import { showEvening } from '../../weather/valley.ts';
import { buildBrackets } from './brackets.ts';
import { oldBridge, viaduct } from './bridges.ts';
import { aimFrom, crossings, followCourse, markers, next, resetCourse, route } from './course.ts';
import banksUrl from './data/banks.bin?url';
import buildingsUrl from './data/buildings.bin?url';
import clearingsUrl from './data/clearings.webp?url';
import coverUrl from './data/cover.webp?url';
import cuttingsUrl from './data/cuttings.bin?url';
import heightUrl from './data/height.bin?url';
import homesUrl from './data/homes.bin?url';
import fieldsUrl from './data/fields.webp?url';
import ownersUrl from './data/owners.webp?url';
import info from './data/region.json';
import roadsUrl from './data/roads.bin?url';
import plantsUrl from './data/survey.bin?url';
import surveyed from './data/survey.json';
import treesUrl from './data/trees.webp?url';
import wildUrl from './data/wild.webp?url';
import { drawMap, prepareMap } from './map.ts';
import { script } from './radio.ts';
import { PAY, RANKS, RULES, WORDS } from './rules.ts';

/* The Mach Loop: 50 km by 40 km of mid-Wales at its real size, flown freely */
let region: Region,
  land: Land,
  woods: Woods,
  village: Village,
  bridges: Bridges,
  cuttings: Cuttings,
  brackets: ReturnType<typeof buildBrackets>;
const root = new THREE.Group();
root.userData.world = true;
let settled = false;

const ahead = () => markers[Math.min(next, markers.length - 1)];
const away = () => Math.hypot(ahead().x - pose.pos.x, ahead().z - pose.pos.z);

const world: World = {
  name: 'Mach Loop',
  gates: markers,
  route,
  margin: (x, z) => region.margin(x, z),
  // The same low sun, but paler: the canyon's orange turned every green field brown. Cool light from the sky fills the shade
  light: { sun: 0xffc285, sunPower: 7.2, sky: 0x9db2f0, ground: 0x66703f, skyPower: 1.7, beneath: 0x2c3318 },

  async build(progress) {
    region = await Region.load(info, heightUrl, coverUrl, { clearings: clearingsUrl, trees: treesUrl });
    await progress();
    const [survey, photos] = await Promise.all([
      Survey.load(surveyed, PLOT, {
        plants: plantsUrl,
        banks: banksUrl,
        fields: fieldsUrl,
        owners: ownersUrl,
        wild: wildUrl,
      }),
      loadPhotos(),
    ]);
    const roads = new Roads(info.cover, readLines(await readBytes(roadsUrl)));
    cuttings = await Cuttings.load(region, cuttingsUrl);
    land = new Land(region, survey, photos, roads, cuttings);
    cuttings.build(land);
    root.add(land.group, cuttings.group);
    const homes = readHomes(await readBytes(homesUrl)).filter((h) => !onRoad(h, (x, z) => roads.clear(x, z)));
    village = new Village(region, land, homes);
    bridges = new Bridges(region, land, roads.lines, viaduct, oldBridge);
    const built = builtUp(await readBytes(buildingsUrl), homes),
      taken = (x: number, z: number) => bridges.taken(x, z);
    woods = new Woods(
      region,
      land,
      {
        inside: (x, z, room) => built.inside(x, z, room) || taken(x, z),
        block: (x, z) => built.block(x, z) || taken(x, z),
      },
      roads,
      survey,
    );
    root.add(village.group, bridges.group, woods.group);
    await progress();
    brackets = buildBrackets(region);
    root.add(brackets.group);
    prepareMap(region);
    followCourse(region);
    root.visible = false;
    scene.add(root);
  },
  show(on) {
    root.visible = on;
    showEvening(on);
    if (on) camera.far = 42000;
  },
  reset: resetCourse,

  groundAt: (x, z) => region.groundAt(x, z),
  isWater: (x, z) => region.isWater(x, z),
  sunlit: (x, y, z) => land.sunlit(x, y, z),
  shadeLevel: (x, z) => region.rough(x, z) + 20,

  // markers are light, not something to shake the jet or echo off
  past: () => 1e9,
  gap: (gate) => Math.hypot((gate as (typeof markers)[0]).x - pose.pos.x, gate.z - pose.pos.z),
  overSea: () => region.rough(pose.pos.x, pose.pos.z) < 0.25,
  surface: () => (world.overSea() ? 'sea' : 'ground'),
  heightNow: () => pose.pos.y - region.groundAt(pose.pos.x, pose.pos.z),
  canRestart: () => Math.hypot(pose.pos.x - start.x, pose.pos.z - start.z) > 5000,
  next: () => [away(), ahead()],
  target() {
    const m = ahead(),
      bearing = -wrapA(Math.atan2(m.x - pose.pos.x, m.z - pose.pos.z) - Math.atan2(pose.fwd.x, pose.fwd.z));
    return {
      distance: away(),
      text:
        run.ready && m.place === 0
          ? 'to start line'
          : run.on && m.place === markers.length - 1
            ? 'to finish'
            : `to ${m.label}`,
      bearing: state.manual ? bearing : undefined,
    };
  },

  animate() {},
  place(view) {
    const eye = (view as THREE.Camera).position;
    const began = performance.now();
    if (settled) land.update(eye, state.t, TOUCH ? 1 : 2);
    else land.settle(eye, state.t);
    cuttings.update(eye);
    village.update(eye);
    bridges.update(eye);
    // The trees can stop anywhere, so they come last and get what's left of a millisecond
    woods.update(eye, settled ? Math.max(0.3, 1 - (performance.now() - began)) : Infinity);
    settled = true;
    brackets.step(pose.pos);
    state.open = 1;
  },
  drawMap,
  mapSpan: '5 KM',
  gatePoint: (_, out) => out.set(ahead().x, region.rough(ahead().x, ahead().z) + 80, ahead().z),
};
const start = route.at(route.start, new THREE.Vector3());

// A jump to somewhere new needs its ground straight away
on('cut', () => {
  settled = false;
  if (region) aimFrom(route.nearest(pose.pos.x, pose.pos.z));
});

export const machLoop: Mission = {
  id: 'mach-loop',
  name: 'Mach Loop',
  flight: 'free',
  world,
  rules: RULES,
  pay: PAY,
  ranks: RANKS,
  words: WORDS,
  stretches: { names: markers.map((m) => m.label), crossings },
  radio: script,
};
