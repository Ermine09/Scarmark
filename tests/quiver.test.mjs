import { test } from "node:test";
import assert from "node:assert/strict";
import { ammoKind, ammoHeldBy, quiverRefusal } from "../module/rules/index.mjs";

const missile = (id, name, quantity = 1, container = "") => ({ id, name, type: "missile", system: { quantity, container } });
const box = (id, name) => ({ id, name, type: "container", system: {} });

test("arrows and bolts are told by name, ballista bolts are neither", () => {
  for (const name of ["Šíp (dlouhý luk, průrazný)", "Šíp (Fey)", "Arrow (Bodkin)"]) assert.equal(ammoKind(missile("a", name)), "arrow", name);
  for (const name of ["Šipka (těžká, průrazná)", "Šipka pro samostříl (malá)", "Bolt (Bodkin)"]) assert.equal(ammoKind(missile("a", name)), "bolt", name);
  for (const name of ["Šíp do balisty", "Kule", "Dýka (vrhací)"]) assert.equal(ammoKind(missile("a", name)), null, name);
});

test("a quiver and a bolt case take only their own, a backpack anything", () => {
  assert.equal(ammoHeldBy(box("q", "Toulec")), "arrow");
  assert.equal(ammoHeldBy(box("p", "Pouzdro na šipky")), "bolt");
  assert.equal(ammoHeldBy(box("s", "Pouzdro na svitky")), null);
  const items = [box("q", "Toulec"), box("b", "Batoh")];
  assert.equal(quiverRefusal(items, "q", missile("a", "Šipka (svěcená)"), 1), "kind");
  assert.equal(quiverRefusal(items, "b", missile("a", "Šipka (svěcená)"), 50), null);
});

test("ten pieces fit, the eleventh does not; the changed stack is not counted twice", () => {
  const items = [box("q", "Toulec"), missile("a", "Šíp (dlouhý luk)", 8, "q")];
  assert.equal(quiverRefusal(items, "q", missile("b", "Šíp (svěcený)"), 2), null);
  assert.equal(quiverRefusal(items, "q", missile("b", "Šíp (svěcený)"), 3), "count");
  assert.equal(quiverRefusal(items, "q", items[1], 10, "a"), null);
  assert.equal(quiverRefusal(items, "q", items[1], 11, "a"), "count");
});
