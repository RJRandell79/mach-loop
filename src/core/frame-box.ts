import { Vector4, type Matrix4 } from 'three';

const corner = new Vector4();

/**
 * The part of the screen that a box in the world can cover, from 0 to 1 each way: left, bottom, right, top.
 * "ToClip" takes the box's own space to the camera's clip space. If any corner is level with the camera or behind it,
 * the answer is the whole screen. It can be too big but never too small.
 */
export function screenBox(low: number[], high: number[], toClip: Matrix4, out: Vector4): Vector4 {
  let left = Infinity,
    bottom = Infinity,
    right = -Infinity,
    top = -Infinity;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? high[0] : low[0], i & 2 ? high[1] : low[1], i & 4 ? high[2] : low[2], 1).applyMatrix4(toClip);
    if (corner.w < 0.01) return out.set(-1, -1, 2, 2);
    const x = (corner.x / corner.w) * 0.5 + 0.5,
      y = (corner.y / corner.w) * 0.5 + 0.5;
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }
  // A little over, for rounding and for samples held just inside the edge of the picture
  return out.set(left - 0.003, bottom - 0.003, right + 0.003, top + 0.003);
}
