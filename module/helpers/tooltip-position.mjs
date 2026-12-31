/** Where the tooltip box (helpers/item-tooltip.mjs) goes. Pure: no Foundry globals. */

/**
 * The top left corner of the box: next to the pointer (`offset` right of and below it), inside the window of the hovered element along each axis where the box fits in it, else inside the screen. Always at least 8 pixels from the edge it is kept in.
 *
 * @param {{x: number, y: number}} pointer
 * @param {{width: number, height: number}} box the size of the tooltip
 * @param {{left: number, right: number, top: number, bottom: number, width: number, height: number}|null|undefined} frame the window of the hovered element, when there is one
 * @param {{width: number, height: number}} screen
 * @param {number} [offset]
 * @returns {{left: number, top: number}}
 */
export function tipPosition(pointer, box, frame, screen, offset = 15) {
  const within = (at, size, low, high) => Math.max(low + 8, Math.min(at + offset, high - size - 8));
  const fitsX = Boolean(frame) && frame.width >= box.width + 16;
  const fitsY = Boolean(frame) && frame.height >= box.height + 16;
  return {
    left: within(pointer.x, box.width, fitsX ? frame.left : 0, fitsX ? frame.right : screen.width),
    top: within(pointer.y, box.height, fitsY ? frame.top : 0, fitsY ? frame.bottom : screen.height)
  };
}
