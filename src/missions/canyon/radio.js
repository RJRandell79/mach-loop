import url from './voices.mp3?url';
import pieces from './voices.json';
/* What is said on the way in and on the way home */
// Each line: its subtitle, then the recorded pieces that make it up. ME stands for the three phonetic words
const ME = 0,
  FIRST = [
    (me) => `Mission Control, this is ${me}, entering Route Alpha.`,
    ['Mission Control, this is', ME, 'entering Route', 'Alpha'],
  ],
  AGAIN = [(me) => `Mission Control, ${me}. Going round again.`, ['Mission Control,', ME, 'Going round again.']];
const REPLIES = [
  [(me) => `${me}, you are cleared for Route Alpha. Stay low.`, [ME, 'you are cleared for Route Alpha. Stay low.']],
  [(me) => `${me}, Control. Route Alpha is yours. Good luck.`, [ME, 'Control. Route Alpha is yours. Good luck.']],
  [
    (me) => `Copy, ${me}. Skies are clear. Watch those bridges.`,
    ['Copy,', ME, 'Skies are clear. Watch those bridges.'],
  ],
  [
    (me) => `${me}, we have you on radar. Cleared for Route Alpha.`,
    [ME, 'we have you on radar. Cleared for Route Alpha.'],
  ],
  [(me) => `Roger, ${me}. Mind the G in those bends.`, ['Roger,', ME, 'Mind the G in those bends.']],
  [(me) => `${me}, Control. Clock starts at the canyon mouth.`, [ME, 'Control. Clock starts at the canyon mouth.']],
];
const DARE = [
  (me) => `${me}, your best score still stands. Go and beat it.`,
  [ME, 'your best score still stands. Go and beat it.'],
];
const SIGNOFF = ['Copy that. Going in.', 'Roger. Here we go.', 'Understood. Heading in.', 'Copy, Control. Out.'].map(
  (t) => [() => t, [t]],
);
// The welcome home: clear of the canyon first, then the rank, spoken as the results card comes up
const HOMING = [
  'Get some rest, then go again.',
  'A solid run. Welcome home.',
  'Nice flying. Welcome home.',
  'Very nicely flown. Welcome home.',
  'Superb flying. Welcome home.',
  'They will be talking about that one.',
];

const CLEAR = [(me) => `${me}, you are clear of Route Alpha.`, [ME, 'you are clear of Route Alpha.']];
export const script = {
  url,
  pieces,
  first: FIRST,
  again: AGAIN,
  replies: REPLIES,
  dare: DARE,
  signoff: SIGNOFF,
  clear: CLEAR,
  homing: HOMING,
};
