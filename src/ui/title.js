import { CREDIT } from '../aircraft/f15/model.js';
import { AC } from '../audio/index.js';
import { setCam } from '../cameras/index.js';
import { call, CALL_MAX, CALL_MIN, onAir, setCall, setSpoken, spoken, tidy } from '../career/callsign.js';
import { TOUCH } from '../core/device.js';
import { byId } from '../core/dom.js';
import { emit, notify, on } from '../core/events.ts';
import { mission } from '../core/mission.ts';
import { prepare } from '../core/prepare.js';
import { state } from '../core/state.js';
import { save } from '../core/storage.ts';
import { endDemo, startDemo } from '../missions/demo.js';
import { openRun } from '../missions/index.js';
import { setManual, setPlay, startRun } from '../missions/session.js';
import { hasReplay, raceBest, setRaceBest } from '../scoring/replay.ts';
import { dropRun } from '../scoring/run.js';
import { showCard } from './results.js';
import { showBoard, topLine } from './scores.js';
import { hideToast } from './toast.js';
/* ───────────────────────── Title screen ────────────────────────────────
   The title sits over a live flight. */
const titled = () => document.body.classList.contains('titled');
export function showTitle(on) {
  document.body.classList.toggle('titled', on);
  state.flying = !on;
  byId('title').inert = !on;
  askCall(false);
  showBoard(false);
  if (!on) return;
  emit('covered', 'title');
  endDemo();
  dropRun();
  showCard(false);
  if (state.manual) setManual(false, true);
  hideToast();
  if (!state.playing) setPlay(true);
  if (state.mode !== 'flyby') setCam('flyby');
  topLine();
  setTimeout(() => byId('ranked').focus({ preventScroll: true, focusVisible: false }), 80);
}
byId('ranked').onclick = () => askCall(true);
byId('demo').onclick = () => {
  showTitle(false);
  startDemo();
};
byId('menu').onclick = byId('totitle').onclick = () => showTitle(true);
byId('how').textContent = TOUCH ? 'Drag to steer. Pull down to climb.' : 'Arrow keys or drag to steer. Down climbs.';
/* Entry form, on the title screen */
function askCall(on) {
  byId('title').classList.toggle('entry', on);
  byId('form').hidden = !on;
  byId('choices').hidden = on;
  if (!on) return;
  const e = byId('callsign');
  e.value = call;
  showCall();
  if (!TOUCH)
    setTimeout(() => {
      e.focus();
      e.select();
    }, 60);
}
function showCall() {
  const e = byId('callsign'),
    c = tidy(e.value);
  if (e.value !== c) e.value = c;
  const ok = c.length >= CALL_MIN;
  byId('phonetic').textContent = ok
    ? onAir(c)
    : c
      ? `${CALL_MIN - c.length} more letter${CALL_MIN - c.length > 1 ? 's' : ''}`
      : `${CALL_MIN} to ${CALL_MAX} letters`;
  byId('phonetic').className = ok ? 'ok' : '';
  byId('takeoff').disabled = !ok;
  byId('race').hidden = !(ok && hasReplay(c));
}
function takeOff() {
  const c = tidy(byId('callsign').value);
  if (c.length < CALL_MIN) {
    byId('callsign').focus();
    return;
  }
  setCall(c);
  byId('callsign').blur();
  showTitle(false);
  startRun();
}
export function rankedRun() {
  if (call) startRun();
  else {
    showTitle(true);
    askCall(true);
  }
}
byId('how2').textContent = byId('how').textContent;
byId('callsign').oninput = (e) => {
  if (!e.isComposing) showCall();
};
byId('callsign').addEventListener('compositionend', showCall);
byId('form').onsubmit = (e) => {
  e.preventDefault();
  takeOff();
};
byId('back').onclick = () => {
  askCall(false);
  byId('ranked').focus({ preventScroll: true, focusVisible: false });
};
const showVoice = () => {
  byId('voices').setAttribute('aria-checked', spoken);
};
byId('voices').hidden = !AC;
showVoice();
byId('race').setAttribute('aria-checked', raceBest);
byId('race').onclick = () => {
  setRaceBest(!raceBest);
  byId('race').setAttribute('aria-checked', raceBest);
};
byId('voices').onclick = () => {
  setSpoken(!spoken);
  showVoice();
  emit('voices');
};
byId('start').onclick = () => rankedRun();
byId('place').onclick = () => {
  showTitle(true);
  showBoard(true);
};

/* Which run: the title, its details and a switch between them */
const names = [...byId('runs-pick').querySelectorAll('button')];
on('mission', () => {
  document.title = byId('run-name').textContent = mission.name;
  byId('ranked').lastElementChild.textContent = mission.words.title;
  document.body.dataset.course = mission.id;
  for (const b of names) b.setAttribute('aria-pressed', b.dataset.run === mission.id);
  // The aircraft is the same everywhere, so its maker is credited on every course
  byId('credit').textContent = mission.words.credit ? mission.words.credit + ' ' : '';
  byId('credit').insertAdjacentHTML('beforeend', CREDIT);
  byId('sea').lastChild.textContent = mission.words.restart;
  byId('sea').title = `${mission.words.restart} again (R)`;
  topLine();
});
for (const b of names)
  b.onclick = async () => {
    if (b.dataset.run === mission.id || document.body.classList.contains('moving')) return;
    document.body.classList.add('moving');
    byId('haze').classList.add('on');
    b.setAttribute('aria-busy', 'true');
    await new Promise((r) => setTimeout(r, 380));
    try {
      await openRun(b.dataset.run);
      save('run', b.dataset.run);
      showTitle(true);
      prepare();
    } catch (e) {
      notify("That run couldn't be loaded. Check your connection", 3600);
    }
    b.removeAttribute('aria-busy');
    byId('haze').classList.remove('on');
    document.body.classList.remove('moving');
  };
