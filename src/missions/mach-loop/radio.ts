import type { Line, RadioScript } from '../../core/types.ts';
import url from './voices.mp3?url';
import pieces from './voices.json';

const ME = 0;
const FIRST: Line = [
    (me) => `Mission Control, this is ${me}, entering Route Mike.`,
    ['Mission Control, this is', ME, 'entering Route', 'Mike'],
  ],
  AGAIN: Line = [(me) => `Mission Control, ${me}. Going round again.`, ['Mission Control,', ME, 'Going round again.']],
  REPLIES: Line[] = [
    [(me) => `${me}, you are cleared for Route Mike. Stay low.`, [ME, 'you are cleared for Route Mike. Stay low.']],
    [(me) => `${me}, Control. Route Mike is yours. Good luck.`, [ME, 'Control. Route Mike is yours. Good luck.']],
    [(me) => `Copy, ${me}. Skies are clear. Watch those hills.`, ['Copy,', ME, 'Skies are clear. Watch those hills.']],
    [
      (me) => `${me}, we have you on radar. Cleared for Route Mike.`,
      [ME, 'we have you on radar. Cleared for Route Mike.'],
    ],
    [(me) => `Roger, ${me}. Mind the G in those bends.`, ['Roger,', ME, 'Mind the G in those bends.']],
    [(me) => `${me}, Control. Clock starts at the first marker.`, [ME, 'Control. Clock starts at the first marker.']],
  ],
  DARE: Line = [
    (me) => `${me}, your best score still stands. Go and beat it.`,
    [ME, 'your best score still stands. Go and beat it.'],
  ],
  SIGNOFF = ['Copy that. Going in.', 'Roger. Here we go.', 'Understood. Heading in.', 'Copy, Control. Out.'].map(
    (t): Line => [() => t, [t]],
  ),
  CLEAR: Line = [(me) => `${me}, you are clear of Route Mike.`, [ME, 'you are clear of Route Mike.']],
  HOMING = [
    'Get some rest, then go again.',
    'A solid run. Welcome home.',
    'Nice flying. Welcome home.',
    'Very nicely flown. Welcome home.',
    'Superb flying. Welcome home.',
    'They will be talking about that one.',
  ];
export const script: RadioScript = {
  url,
  pieces: pieces as unknown as Record<string, number[]>[],
  first: FIRST,
  again: AGAIN,
  replies: REPLIES,
  dare: DARE,
  signoff: SIGNOFF,
  clear: CLEAR,
  homing: HOMING,
};
