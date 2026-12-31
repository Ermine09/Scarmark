import { test } from "node:test";
import assert from "node:assert";
import { potionEffectsOnItems } from "../module/view/effects-view.mjs";

test("potion effects on items are listed, other item effects and the lines of a potion item are not", () => {
  const potion = { id: "a", transfer: false, flags: { scarmark: { potionSource: "k" } } };
  const passed = { id: "b", transfer: true, flags: { scarmark: { potionSource: "k" } } };
  const own = { id: "c", transfer: false, flags: {} };
  const items = [{ type: "armor", effects: [potion, passed, own] }, { type: "potion", effects: [potion] }];
  assert.deepStrictEqual(potionEffectsOnItems(items), [potion]);
});
