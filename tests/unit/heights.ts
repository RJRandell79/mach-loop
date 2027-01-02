/** Unpack height.bin, as Region.load does. */
export function readHeights(file: Uint8Array, { cols, rows }: { cols: number; rows: number }): Float32Array {
  const n = cols * rows,
    heights = new Float32Array(n);
  for (let r = 0, i = 0, first = 0; r < rows; r++) {
    let v = first;
    for (let c = 0; c < cols; c++, i++) {
      v += ((file[i] | (file[i + n] << 8)) << 16) >> 16;
      if (!c) first = v;
      heights[i] = v / 10;
    }
  }
  return heights;
}
