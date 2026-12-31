/** The hit map of the mannequin (sheets/mannequin.mjs): which part each pixel belongs to, the box each part's picture fills and a point inside each part. Pure: the pixels come in as arrays. */

/**
 * @param {number} count the number of parts
 * @param {(index: number) => ArrayLike<number>} pixelsOf the RGBA pixels of a part's picture (asked for one part at a time, so only one picture is held at once); a part earlier in the order gets a pixel two parts share
 * @param {number} width
 * @param {number} height
 * @param {number} alphaMin a pixel at least this opaque belongs to the part
 * @returns {{map: Uint8Array, parts: ({x: number, y: number, w: number, h: number, cx: number, cy: number}|null)[]}}
 *   map: per pixel 0 (no part) or the index of its part + 1; parts: the box of each picture (every pixel that is not fully transparent, so the soft edge is drawn too) and the middle of the pixels the part got (cx, cy), or null for an empty picture
 */
export function mannequinMap(count, pixelsOf, width, height, alphaMin) {
  const map = new Uint8Array(width * height);
  const parts = [];
  for (let index = 0; index < count; index += 1) {
    const pixels = pixelsOf(index);
    let left = width, top = height, right = -1, bottom = -1, sumX = 0, sumY = 0, won = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const p = y * width + x;
        const alpha = pixels[p * 4 + 3];
        if (!alpha) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (alpha >= alphaMin && !map[p]) { map[p] = index + 1; sumX += x; sumY += y; won += 1; }
      }
    }
    parts.push(right < 0 ? null : {
      x: left, y: top, w: right - left + 1, h: bottom - top + 1,
      cx: won ? sumX / won : (left + right) / 2, cy: won ? sumY / won : (top + bottom) / 2
    });
  }
  return { map, parts };
}
