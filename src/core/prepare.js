import { emit } from './events.ts';
import { scene } from './stage.js';
import { blur, composer } from './view.js';
/* A phone stops for a moment to prepare a shader the first time something is drawn with it. Most things are drawn behind the
   title anyway, but some only show themselves in flight: the marker squares, a ghost to race, the cockpit, a crash.
   Trees and anything else drawn many at once are left alone. They're ready soon enough, and drawing them early changes the
   canyon's first few pictures very slightly. */

/** Draw something with every material that's hidden, then hide it again. Call it while the screen is covered. */
export function prepare() {
  emit('prepare'); // for anything that isn't put together until it's needed
  const known = new Set(),
    undo = [],
    set = (o, key, value) => {
      if (o[key] === value) return;
      undo.push([o, key, o[key]]);
      o[key] = value;
    },
    look = (o, above, hidden) => {
      if (!o.visible && o.userData.world) return; // another place to fly, which has its own light and air
      const line = [...above, o];
      hidden ||= !o.visible;
      // Casting a shadow takes a shader of its own
      const kind = o.material && [o.material].flat().map((m) => m.uuid) + o.castShadow;
      if (hidden && kind && !o.isInstancedMesh && !known.has(kind)) {
        known.add(kind);
        for (const p of line) set(p, 'visible', true);
        set(o, 'frustumCulled', false);
      }
      for (const c of o.children) look(c, line, hidden);
    };
  look(scene, [], false);
  composer.render();
  for (const [o, key, value] of undo.reverse()) o[key] = value;
  blur.reset = true;
}
