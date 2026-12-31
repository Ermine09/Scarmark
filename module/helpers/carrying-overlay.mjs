/** Carrying: the picture of a rider on the token of its carrier, half the side of the carrier (a quarter of its area) in the upper right corner, the next riders to its left; a rider of a rider the same way on the picture of the one it sits on. A child of the token, so it moves, hides and goes with it. */
import { ridersOf, carrierOf } from "./carrying.mjs";
import { riderBoxes } from "../rules/index.mjs";
import { hideTokensWhen } from "./token-visibility.mjs";

const KEY = "_scarmarkRiders";

/** Bring the rider pictures of a token placeable in step with those who sit on it, the whole chain (rules/carrying.mjs riderBoxes). */
function syncRiders(placeable) {
  const boxes = riderBoxes({ x: 0, y: 0, w: placeable.w, h: placeable.h }, placeable.document, ridersOf);
  const sprites = placeable[KEY] ??= new Map();
  for (const [id, sprite] of sprites) {
    if (boxes.some(({ rider }) => rider.id === id)) continue;
    sprite.destroy();
    sprites.delete(id);
  }
  for (const { rider, x, y, w, h } of boxes) {
    let sprite = sprites.get(rider.id);
    if (!sprite) {
      sprite = new globalThis.PIXI.Sprite();
      sprite.eventMode = "none";
      sprites.set(rider.id, sprite);
      foundry.canvas.loadTexture(rider.texture.src).then(texture => {
        if (sprite.destroyed || !texture) return;
        const { width, height } = sprite;
        sprite.texture = texture;
        sprite.width = width;
        sprite.height = height;
      });
    }
    // Added again each time, in the order of the chain, so a rider is always drawn above the one it sits on.
    placeable.addChild(sprite);
    sprite.width = w;
    sprite.height = h;
    sprite.position.set(x, y);
  }
}

/** Register the hooks (called when the module loads). */
export function registerCarryingOverlay() {
  // The rider stands on the place of its carrier: not drawn, so a click reaches the carrier.
  hideTokensWhen(token => Boolean(carrierOf(token)));
  Hooks.on("refreshToken", syncRiders);
  Hooks.on("scarmarkRidersChanged", syncRiders);
}
