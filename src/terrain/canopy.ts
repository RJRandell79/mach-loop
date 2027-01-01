import { TOUCH } from '../core/device.js';

/*
 * Woods seen from too far off for trees. The ground shader paints their crowns on the hillside instead, and has to match the trees it
 * takes over from, so what both need to know is here.
 */

/** Trees are drawn up to here. They shrink away over the last third of it, a few at a time, while the painted crowns come up under them. */
export const TREES_TO = TOUCH ? 1500 : 2200;

/** Which stands of conifer are larch, turning gold: above about 0.8. The same sum as LARCH. */
export const larch = (x: number, z: number): number =>
  Math.sin(x * 0.011 + 2 * Math.sin(z * 0.007)) * Math.sin(z * 0.013 + 1.3);
export const LARCH = 'sin(P.x*.011+2.*sin(P.z*.007))*sin(P.z*.013+1.3)';

/** Crowns each way before the painted ones repeat, and how many metres that is. */
const CROWNS = 96;
export const ACROSS = CROWNS * 8.5;

/** Towards something along the ground, for a shader. */
export const along = ({ x, z }: { x: number; z: number }): string =>
  `vec2(${(x / Math.hypot(x, z)).toFixed(4)},${(z / Math.hypot(x, z)).toFixed(4)})`;

/**
 * Crowns from above. The sun here never moves, so the light can be drawn in. First: how much of it falls on each part, brighter on the sunny
 * side of a crown. Second: how high up it is, and so how dark, down to the gaps between them.
 */
export const crownPattern = (sun: { x: number; z: number }): string => `
  vec2 crowns(vec2 u){ vec2 p=u*${CROWNS}., i=floor(p), f=p-i, from=vec2(0.); float a=9., id=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), c=mod(i+g,${CROWNS}.), o=g+.1+.8*vec2(h21(c+5.1),h21(c+47.3))-f;
      float d=dot(o,o)*(.75+.5*h21(c+11.9)); if(d<a){ a=d; from=-o; id=h21(c+71.7); } }
    float side=dot(from,${along(sun)});
    return vec2(clamp(.5+side*.85,0.,1.), clamp(1.05-a*1.9,0.,1.)*(.62+.38*id)); }`;
