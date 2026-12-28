import { toggleSound } from '../audio/index.js';
import { setCam } from '../cameras/index.js';
import { byId } from '../core/dom.js';
import { state } from '../core/state.js';
import { blur } from '../core/view.js';
import { keyIn } from './state.js';
import { STEER } from './stick.js';
import { restart, setManual, setPlay, setSpeed, startRun } from '../missions/session.js';
import { run } from '../scoring/run.js';
import { rankedRun, showTitle } from '../ui/title.js';
import { showStats, statsShown } from '../ui/stats.js';
import { toast } from '../ui/toast.js';
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const inRange = e.target === byId('throttle'),
    k = e.key;
  if (k === ' ') {
    if (e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    setPlay(!state.playing);
  } else if (k === '1') setCam('chase');
  else if (k === '2') setCam('cockpit');
  else if (k === '3') setCam('flyby');
  else if (k === 'm' || k === 'M') toggleSound();
  else if (state.manual)
    return; // the arrows steer while you have control
  else if (!inRange && (k === 'ArrowUp' || k === 'ArrowRight')) {
    e.preventDefault();
    setSpeed(state.want + 0.1);
  } else if (!inRange && (k === 'ArrowDown' || k === 'ArrowLeft')) {
    e.preventDefault();
    setSpeed(state.want - 0.1);
  }
});
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'f') {
    setManual(!state.manual);
    return;
  }
  if (k === 'r') {
    if (run.on || run.ready || byId('card').classList.contains('on')) startRun();
    else restart();
    return;
  }
  if (k === 'enter' && e.target.tagName !== 'BUTTON' && !run.on) {
    rankedRun();
    return;
  }
  if (k === 'b') {
    blur.on = !(blur.on && blur.enabled);
    if (blur.on) {
      blur.enabled = true;
      blur.reset = true;
    }
    toast(blur.on ? 'Motion blur on' : 'Motion blur off');
    return;
  }
  if (k === 'p') {
    showStats(!statsShown());
    return;
  }
  if (k === '+' || k === '=') {
    setSpeed(state.want + 0.1);
    return;
  }
  if (k === '-' || k === '_') {
    setSpeed(state.want - 0.1);
    return;
  }
  const m = STEER[k];
  if (state.manual && m) {
    if (e.target !== byId('throttle')) e.preventDefault();
    keyIn[m] = 1;
  }
});
// While the title is up, keys belong to it and not to the jet
addEventListener(
  'keydown',
  (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (state.flying) {
      if (k === 'escape') {
        if (run.on && state.playing) {
          setPlay(false);
          toast('Paused. Esc again for the title', 2600);
        } else showTitle(true);
      }
      return;
    }
    if (e.target === byId('callsign')) {
      e.stopImmediatePropagation();
      if (k === 'escape') byId('back').click();
      return;
    }
    if (k === 'm' || k === 'tab') return;
    e.stopImmediatePropagation();
    if (!byId('form').hidden) {
      if (k === 'escape') byId('back').click();
      return;
    }
    if (!byId('board').hidden) {
      if (k === 'escape') byId('done2').click();
      return;
    }
    const b = document.activeElement,
      own = b && b.closest && b.closest('#title') && b.tagName === 'BUTTON';
    if (k === 'arrowdown' || k === 'arrowup') {
      e.preventDefault();
      const L = [byId('ranked'), byId('demo'), byId('scores')],
        n = L.indexOf(b);
      L[(Math.max(n, 0) + (n < 0 ? 0 : k === 'arrowdown' ? 1 : 2)) % 3].focus();
    } else if (k === 'enter' && !own) {
      e.preventDefault();
      byId('ranked').click();
    }
  },
  true,
);
