import { emit } from '../core/events.ts';
import { load, save } from '../core/storage.ts';
/* ───────────────────────── Callsign and radio ──────────────────────────
   Up to eight letters; the first three go out on air in the NATO alphabet. The exchange plays over the
   run in from the sea, as subtitles and as recorded voices. The recordings are part of the page and play
   through the game's own sound, because a phone's speech engine takes the audio away from everything else.
   Pilot: from the CSTR VCTK Corpus, University of Edinburgh, CC BY 4.0. Control: LibriVox, public domain. */
const NATO = Object.fromEntries(
  'Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliet Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu'
    .split(' ')
    .map((w) => [w[0], w]),
);
export const CALL_MAX = 8,
  CALL_MIN = 3,
  tidy = (s) =>
    s
      .normalize('NFD')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, CALL_MAX),
  onAir = (c) => [...c.slice(0, 3)].map((l) => NATO[l]).join(' ');
export let call = tidy(load('callsign') || ''),
  spoken = load('voices') !== 'off';
if (call.length < CALL_MIN) call = '';
export function setCall(c) {
  const changed = c !== call;
  call = c;
  save('callsign', c);
  emit('callsign', changed);
}
export function setSpoken(on) {
  spoken = on;
  save('voices', on ? 'on' : 'off');
}
