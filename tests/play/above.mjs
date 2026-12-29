/* The surveyed country from anywhere, without the jet, to check it by eye or lay it over the survey.

   node tests/play/above.mjs out-folder name:x,y,z:x,y,z[:width-in-metres] ...

   Each picture is from the first place, looking at the second. Heights are above the ground there. With a width, it's a flat plan. */
import fs from 'node:fs';
import { browser, buildForTest, open } from './pages.mjs';

const [out, ...shots] = process.argv.slice(2),
  [width, height] = (process.env.SIZE || '900x900').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
if (!process.env.NO_BUILD) buildForTest();
const chrome = await browser(),
  { page, errors } = await open(chrome, 'new', { width, height, run: 'mach-loop' });
for (const shot of shots) {
  const [name, from, to, across] = shot.split(':'),
    { picture, ...info } = await page.evaluate(
      ([from, to, across, width, height]) => {
        const G = window.__game,
          { renderer } = G,
          { scene, camera } = G.composer.passes[0],
          ground = G.world.groundAt,
          render = (G.render ??= G.composer.render.bind(G.composer));
        G.composer.render = () => {};
        G.showTitle(false);
        G.setManual(false, true);
        G.emit('cut');
        G.tick(1e-6);
        G.composer.passes[0].camera = camera;
        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
        const view = camera.clone();
        view.aspect = width / height;
        view.fov = 50;
        view.position.set(from[0], ground(from[0], from[2]) + from[1], from[2]);
        view.near = 1;
        if (across) {
          view.fov = (Math.atan(across / 2 / from[1]) * 360) / Math.PI;
          view.up.set(0, 0, -1);
        }
        view.updateProjectionMatrix();
        view.lookAt(to[0], ground(to[0], to[2]) + to[1], to[2]);
        view.updateMatrixWorld();
        G.emit('cut');
        G.world.place(view);
        let sun;
        scene.traverse((o) => o.isDirectionalLight && (sun = o));
        const middle = across
            ? view.position
            : view.position.clone().lerp({ x: to[0], y: ground(to[0], to[2]), z: to[2] }, 0.3),
          d = sun.position.clone().sub(sun.target.position);
        sun.target.position.set(middle.x, ground(middle.x, middle.z), middle.z);
        sun.position.copy(sun.target.position).add(d);
        sun.target.updateMatrixWorld();
        const jet = scene.children.filter((o) => o.visible && !o.isLight && o.position.distanceTo(G.J.pos) < 60),
          sky = scene.children.find((o) => o.renderOrder === 10);
        jet.forEach((o) => (o.visible = false));
        sky.visible = true;
        sky.position.copy(view.position);
        G.composer.setPixelRatio(1);
        G.composer.setSize(width, height);
        G.emit('resize', height);
        G.composer.passes[0].camera = view;
        G.composer.passes[1].enabled = false;
        renderer.info.autoReset = false;
        renderer.info.reset();
        render();
        const { calls, triangles } = renderer.info.render,
          picture = renderer.domElement.toDataURL('image/png');
        G.composer.passes[0].camera = camera;
        jet.forEach((o) => (o.visible = true));
        return { calls, triangles, picture };
      },
      [from.split(',').map(Number), to.split(',').map(Number), +across || 0, width, height],
    );
  fs.writeFileSync(`${out}/${name}.png`, Buffer.from(picture.split(',')[1], 'base64'));
  console.log(name, JSON.stringify(info));
}
errors.forEach((e) => console.log('ERROR', e));
await chrome.close();
process.exit(errors.length ? 1 : 0);
