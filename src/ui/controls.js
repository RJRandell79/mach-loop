import { AC, toggleSound } from '../audio/index.js';
import { sound } from '../audio/state.js';
import { setCam } from '../cameras/index.js';
import { TOUCH } from '../core/device.js';
import { byId } from '../core/dom.js';
import { on } from '../core/events.ts';
import { state } from '../core/state.js';
import { restart, setManual, setPlay, setSpeed } from '../missions/session.js';
import { run } from '../scoring/run.js';
import { hideToast, toast } from './toast.js';
/* The panel at the bottom: cameras, pause, sound, Fly and speed */
document.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => setCam(b.dataset.cam)));
byId('play').onclick = () => setPlay(!state.playing);
byId('fly').onclick = () => setManual(!state.manual);
byId('sea').onclick = () => restart();
byId('sound').onclick = toggleSound;
if (!AC) byId('sound').hidden = true;
// After a mouse or touch press, hand Space and the arrows back to the flight controls
document.querySelector('.panel').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && e.detail) b.blur();
});
byId('throttle').oninput = (e) => setSpeed(+e.target.value);
byId('throttle').onpointerup = (e) => e.target.blur();
function showSound() {
  const p = sound.on && sound.live;
  byId('sound').setAttribute('aria-pressed', p);
  byId('sound').setAttribute('aria-label', p ? 'Mute sound' : 'Turn sound on');
  byId('waves').style.display = p ? '' : 'none';
  byId('mute').style.display = p ? 'none' : '';
  if (p || !sound.on) byId('hint').classList.remove('on');
}
on('sound', showSound);
on('camera', (m) => {
  document.querySelectorAll('[data-cam]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cam === m));
  byId('view').style.cursor = m === 'flyby' ? 'default' : '';
});
on('playing', (p) => {
  byId('play').setAttribute('aria-label', p ? 'Pause' : 'Play');
  byId('playIcon').setAttribute('d', p ? 'M3 2h4v14H3zM11 2h4v14h-4z' : 'M4 1.5v15l12-7.5z');
});
on('speed', (v) => {
  const e = byId('throttle');
  e.value = v;
  e.style.setProperty('--p', ((v - 0.4) / 1.6) * 100 + '%');
  byId('mult').textContent = v.toFixed((v * 10) % 1 > 0.01 && (v * 10) % 1 < 0.99 ? 2 : 1) + '×';
});
on('control', (on) => {
  byId('fly').setAttribute('aria-pressed', on);
  byId('tally').hidden = !on;
});
on('control:taken', (quiet) => {
  byId('hint').classList.remove('on');
  if (!run.on)
    toast(
      !run.ready && !quiet
        ? 'Free flight. Tap Ranked run to score'
        : TOUCH
          ? 'Drag to steer. Pull down to climb'
          : 'Arrow keys or drag to steer. Down climbs',
      4200,
    );
});
on('restart', () => byId('haze').classList.add('on'));
on('restarted', () => {
  byId('haze').classList.remove('on');
  byId('sea').blur();
  byId('start').blur();
});
on('run:inbound', hideToast);
