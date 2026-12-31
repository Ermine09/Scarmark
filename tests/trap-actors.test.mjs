// Trap actors (since 1.4.0): which behaviors a trap's region gets, whether one goes off, whether its test decides what happens, the region around the token, the settings of a placed trap and the item it becomes again, what changes its regions, the Actions panel of a behavior (only "this behavior goes off"), and the view model of the settings. The GM-side documents and the region events need Foundry and are tried in docs/SMOKE_TEST.md.
import "./support/foundry-stub.mjs";
import { test } from "node:test";
import assert from "node:assert";
import { REGION_BEHAVIOR_TRAP, ACTION_TRIGGER_GOES_OFF, ACTION_TRIGGERS } from "../module/config/index.mjs";
import { isArmed, spotRoll, momentActions, resultOf, unarmsAfterCatch, tierRoll, avoidRoll, disarmRoll, blueprintData, withKnown, withoutKnown, behaviorRows, goesOff, triggerOf, inspectedRows, spendsAfterCatch, trapChance, disarmNeedsRoll, disarmAward, migrateTrapSettings, trapPartsData, trapRegionShape, trapBehaviorsData, placedTrapSystem, pickedUpItemData, sourceOf, changesRegions, movesToken, isTrapRowPath, trapBase } from "../module/rules/index.mjs";
import { prepareActionsPanel } from "../module/sheets/actions/action-panel.mjs";
import { buildTrapForm } from "../module/view/trap-view.mjs";

const row = (fields = {}) => ({ when: "crossed", who: "everyone", pause: false, notice: { test: "", difficulty: 0 }, actions: [], ...fields });
const trap = (behaviors = {}, fields = {}) => ({ shape: "circle", size: 1, after: "stays", kind: "trap", tier: 0, disarmModifier: 0, avoidModifier: 0, behaviors, ...fields });

test("behaviorRows: the behaviors with their ids, in order; a row that is not an object is no behavior", () => {
  const system = trap({ a: row(), b: row({ when: "inspected" }) });
  assert.deepStrictEqual(behaviorRows(system).map(([id]) => id), ["a", "b"]);
  assert.deepStrictEqual(behaviorRows({ behaviors: { a: null } }), []);
  assert.deepStrictEqual(behaviorRows({}), []);
});

test("goesOff: not a missing behavior, not for one who knows the trap", () => {
  const system = trap({}, { knownBy: ["Actor.placer"] });
  assert.strictEqual(goesOff(system, row(), "Actor.mara"), true);
  assert.strictEqual(goesOff(system, row(), "Actor.placer"), false, "the one who placed it is ignored");
  assert.strictEqual(goesOff(system, undefined, "Actor.mara"), false);
});

test("trapChance: 80 % at tier 0 down to 5 % at tier 5; out of range stays in range", () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map(trapChance), [80, 60, 45, 30, 15, 5]);
  assert.deepStrictEqual([-3, 9, undefined, "2"].map(trapChance), [80, 5, 80, 45]);
});

test("disarmNeedsRoll: not at tier 0", () => {
  assert.deepStrictEqual([0, 1, 5, undefined].map(disarmNeedsRoll), [false, true, true, false]);
});

test("disarmAward: a true trap gives itself or its parts, a rigged item only loses its trap, a failure gives nothing", () => {
  assert.deepStrictEqual([["trap", "perfect"], ["trap", "parts"], ["trap", "blueprint"], ["rigged", "perfect"], ["rigged", "parts"], ["rigged", "blueprint"], ["trap", "failed"], ["trap", "sprung"]].map(([kind, outcome]) => disarmAward(kind, outcome)), ["item", "parts", "blueprint", "defused", "defused", "defused", null, null]);
});

test("resultOf: every roll has its default route, and a row can say another; the second roll and the disarm only go forward", () => {
  const route = (step, row) => ["cs", "ms", "mf", "cf", null].map(level => resultOf(row, step, level)).map(r => [r.then, r.learn]);
  assert.deepStrictEqual(route("spot"), [["end", true], ["avoid", false], ["caught", true], ["caught", false], ["caught", true]]);
  assert.deepStrictEqual(route("avoid"), [["end", true], ["end", true], ["caught", true], ["caught", false], ["caught", true]]);
  assert.deepStrictEqual(route("disarm"), [["disarmed", true], ["disarmed", true], ["caught", true], ["caught", true], ["caught", true]]);
  assert.deepStrictEqual(resultOf({ results: { spotMs: { then: "disarm", learn: true } } }, "spot", "ms"), { slot: "spotMs", then: "disarm", learn: true });
  assert.strictEqual(resultOf({}, "avoid", "cf").slot, "avoidCf");
});

test("unarmsAfterCatch: only the unarmed choice", () => {
  assert.deepStrictEqual(["stays", "unarmed", "spent", undefined].map(after => unarmsAfterCatch(after)), [false, true, false, false]);
});

test("the avoid roll is Agility for a true trap and Dexterity for a rigged item unless the trap names a test; the disarm roll is Dexterity; each against the tier", () => {
  assert.deepStrictEqual(avoidRoll({ tier: 2, avoidModifier: -10 }), { test: "attribute:agl", modifier: 15, multiplier: 2, floor: 5 });
  assert.deepStrictEqual(avoidRoll({ kind: "rigged", tier: 0 }), { test: "attribute:dex", modifier: 60, multiplier: 2, floor: 5 });
  assert.deepStrictEqual(avoidRoll({ kind: "rigged", tier: 3, avoidTest: "skill:Tinkering" }), { test: "skill:Tinkering", modifier: 10, multiplier: 0.4, floor: 5 });
  assert.deepStrictEqual(disarmRoll({ disarmTier: 1, disarmModifier: 5 }), { test: "attribute:dex", modifier: 45, multiplier: 2, floor: 5 });
  assert.deepStrictEqual(disarmRoll({ disarmTier: 4, disarmTest: "attribute:int" }), { test: "attribute:int", modifier: -5, multiplier: 2, floor: 5 });
  assert.deepStrictEqual(tierRoll("", "attribute:per", 0, 0), { test: "attribute:per", modifier: 60, multiplier: 2, floor: 5 });
});

test("blueprintData: a formula whose ingredients are the parts and whose result is the trap; none for a trap with no parts", () => {
  const actor = { name: "Bear trap", img: "i.png", system: { kind: "trap", behaviors: {}, source: { name: "Bear trap", type: "gear", system: { isTrap: true, trap: {}, parts: [{ id: "p1", name: "Spring", quantity: 2 }] } } } };
  const formula = blueprintData(actor, "How to make: Bear trap");
  assert.strictEqual(formula.type, "formula");
  assert.deepStrictEqual(formula.system.ingredients, [{ id: "p1", tag: "", item: "Spring", quantity: 2 }]);
  assert.strictEqual(formula.system.result.name, "Bear trap");
  assert.strictEqual(formula.system.resultData.system.isTrap, true);
  assert.strictEqual(blueprintData({ ...actor, system: { ...actor.system, source: { system: { parts: [] } } } }, "x"), null);
});

test("migrateTrapSettings: the old disarm bonus is the disarm modifier and the chosen test is gone; new settings stay", () => {
  assert.deepStrictEqual(migrateTrapSettings({ shape: "circle", disarm: "skill:traps", disarmDifficulty: -10 }), { shape: "circle", disarmModifier: -10 });
  assert.deepStrictEqual(migrateTrapSettings({ disarmModifier: 5, disarmDifficulty: 3 }), { disarmModifier: 5 });
  assert.deepStrictEqual(migrateTrapSettings({ shape: "circle", size: 1, tier: 2 }), { shape: "circle", size: 1, tier: 2, disarmTier: 2 }, "the disarm tier starts as the old shared one");
  assert.strictEqual(migrateTrapSettings(undefined), undefined);
});

test("migrateTrapSettings: a trap keeps its first behavior only, without name, frequency, spent and disabled; its notice and avoid messages are message actions; removed is spent", () => {
  const old = migrateTrapSettings({ after: "removed", behaviors: {
    a: { name: "Jaws", disabled: false, when: "crossed", who: "everyone", frequency: "once", spent: true, pause: true, notice: { test: "skill:dodge", difficulty: -5, message: "{character} sees iron." }, avoid: { message: "{character} jumps." }, actions: [{ id: "x", when: "goesOff", kind: "injury" }] },
    b: { name: "Alarm", when: "crossed" }
  } });
  assert.strictEqual(old.after, "spent");
  assert.deepStrictEqual(Object.keys(old.behaviors), ["a"]);
  const kept = old.behaviors.a;
  assert.deepStrictEqual(Object.keys(kept).sort(), ["actions", "notice", "pause", "when", "who"]);
  assert.deepStrictEqual(kept.notice, { test: "skill:dodge", difficulty: -5 });
  assert.deepStrictEqual(kept.actions.filter(a => a.kind === "injury").map(a => [a.id, a.when]), [["x", "spotMf"], ["x-spotCf", "spotCf"], ["x-avoidMf", "avoidMf"], ["x-avoidCf", "avoidCf"], ["x-disarmMf", "disarmMf"], ["x-disarmCf", "disarmCf"]], "what a trap did when it went off is now written under every result that catches");
  assert.deepStrictEqual(kept.actions.filter(a => a.kind === "message").map(a => [a.id, a.when, a.message]), [["message-spotCs", "spotCs", "{character} sees iron."], ["message-spotMs", "spotMs", "{character} sees iron."], ["message-avoidCs", "avoidCs", "{character} jumps."], ["message-avoidMs", "avoidMs", "{character} jumps."]]);
  assert.strictEqual(migrateTrapSettings({ after: "spent", behaviors: {} }).after, "spent");
  assert.strictEqual(migrateTrapSettings({ after: "stays", behaviors: { a: { frequency: "once", when: "crossed" } } }).after, "spent", "a behavior that went off once used the trap up");
  assert.strictEqual(migrateTrapSettings({ after: "stays", behaviors: { a: { frequency: "always", when: "crossed" } } }).after, "stays");
  assert.deepStrictEqual(migrateTrapSettings({ behaviors: { "-=a": null } }).behaviors, {});
});

test("migrateTrapSettings: one change of a trap stays that change, it sets no other tier and empties no actions", () => {
  assert.deepStrictEqual(migrateTrapSettings({ tier: 0 }), { tier: 0 });
  for (const row of [{ pause: true }, { notice: { difficulty: 5 } }, { results: { spotMs: { then: "end" } } }]) {
    assert.deepStrictEqual(migrateTrapSettings({ behaviors: { a: structuredClone(row) } }), { behaviors: { a: row } });
  }
});

test("trapRegionShape: centred on the middle of the token, sized in grid squares", () => {
  assert.deepStrictEqual(trapRegionShape({ shape: "circle", size: 3 }, { x: 200, y: 100, width: 1, height: 1 }, 100), { type: "circle", x: 250, y: 150, radius: 150, hole: false });
  assert.deepStrictEqual(trapRegionShape({ shape: "square", size: 2 }, { x: 0, y: 0, width: 2, height: 2 }, 50), { type: "rectangle", x: 0, y: 0, width: 100, height: 100, rotation: 0, hole: false });
});

test("trapBehaviorsData: one region behavior, named after the trap, storing only the id of its row", () => {
  assert.deepStrictEqual(trapBehaviorsData(trap({ a: row() }), "Pit"), [{ type: REGION_BEHAVIOR_TRAP, name: "Pit", system: { row: "a" } }]);
  assert.deepStrictEqual(trapBehaviorsData(trap({}), "Pit"), []);
});

test("placedTrapSystem: the settings, known by the one who placed it, the item kept", () => {
  const system = placedTrapSystem(trap({ a: row() }, { tier: 2, kind: "rigged", disarmModifier: -5, avoidModifier: 10 }), { placerUuid: "Actor.mara", description: "<p>x</p>", source: { name: "Bear trap" } });
  assert.deepStrictEqual(Object.keys(system.behaviors), ["a"]);
  assert.deepStrictEqual([system.kind, system.tier, system.disarmModifier, system.avoidModifier], ["rigged", 2, -5, 10]);
  assert.ok(!("spent" in system));
  assert.deepStrictEqual(system.knownBy, ["Actor.mara"]);
  assert.deepStrictEqual(system.source, { name: "Bear trap" });
  assert.deepStrictEqual(placedTrapSystem(trap()).knownBy, [], "a GM with no character: nobody knows it");
});

test("sourceOf and pickedUpItemData: the gear item comes back with its own fields and the trap as it is now", () => {
  const item = { _id: "i1", folder: "f", sort: 5, ownership: {}, _stats: {}, name: "Bear trap", type: "gear", img: "trap.png", effects: [], system: { weight: 3, value: 10, quantity: 4, container: "box", isTrap: true, trap: trap() } };
  const source = sourceOf(item);
  assert.deepStrictEqual(Object.keys(source).sort(), ["effects", "img", "name", "system", "type"]);
  assert.strictEqual(source.system.quantity, 1);
  assert.strictEqual(source.system.container, "");
  const back = pickedUpItemData({ name: "Bear trap (set)", img: "x.png", system: { ...placedTrapSystem(trap({ a: row() }, { size: 2 }), { source }) } });
  assert.strictEqual(back.name, "Bear trap");
  assert.strictEqual(back.type, "gear");
  assert.strictEqual(back.system.weight, 3);
  assert.strictEqual(back.system.isTrap, true);
  assert.strictEqual(back.system.trap.size, 2, "what the GM changed on the map stays");
  assert.deepStrictEqual(Object.keys(back.system.trap.behaviors), ["a"]);
  assert.ok(!("knownBy" in back.system.trap) && !("source" in back.system.trap));
  const fresh = pickedUpItemData({ name: "Pit", img: "pit.png", system: { ...placedTrapSystem(trap()), description: "deep" } });
  assert.deepStrictEqual([fresh.name, fresh.img, fresh.type, fresh.system.description, fresh.system.quantity], ["Pit", "pit.png", "gear", "deep", 1], "a trap made in the sidebar becomes a new gear item");
});

test("changesRegions and movesToken: what makes a trap's region again", () => {
  assert.strictEqual(changesRegions({ system: { size: 2 } }), true);
  assert.strictEqual(changesRegions({ system: { behaviors: { main: { when: "crossed" } } } }), true, "the first change of a behavior that was not stored makes its row, which the region names");
  assert.strictEqual(changesRegions({ system: { behaviors: { "-=a": null } } }), true);
  assert.strictEqual(changesRegions({ system: { knownBy: ["Actor.a"] } }), false);
  assert.strictEqual(changesRegions({ name: "x" }), false);
  assert.strictEqual(movesToken({ x: 5 }), true);
  assert.strictEqual(movesToken({ hidden: false }), false);
});

test("trapBase and isTrapRowPath: the settings of a trap actor and of a gear item, and the actions of one behavior", () => {
  assert.strictEqual(trapBase("Actor", "trap"), "system");
  assert.strictEqual(trapBase("Item", "gear"), "system.trap");
  assert.strictEqual(trapBase("Actor", "character"), null);
  assert.strictEqual(isTrapRowPath("Actor", "trap", "system.behaviors.a1.actions"), true);
  assert.strictEqual(isTrapRowPath("Item", "gear", "system.trap.behaviors.a1.actions"), true);
  assert.strictEqual(isTrapRowPath("Item", "gear", "system.actions"), false);
  assert.strictEqual(isTrapRowPath("Item", "region", "system.behaviors.0.actions"), false, "a saved region's behaviors are not a trap's");
  assert.strictEqual(isTrapRowPath("Actor", "trap", "system.behaviors..actions"), false);
});

test("the Actions panel of a behavior of a trap offers the twelve results of its rolls, and no other panel offers them", () => {
  assert.strictEqual(ACTION_TRIGGERS[ACTION_TRIGGER_GOES_OFF].kinds.includes("test"), false, "no test, so no chains");
  const actor = { documentName: "Actor", type: "trap", _source: { system: trap({ a: row({ actions: [{ id: "x", kind: "message", when: "" }] }) }) } };
  const when = prepareActionsPanel(actor, "system.behaviors.a.actions").rows[0].when.options.map(o => o.value);
  assert.deepStrictEqual(when, ["spotCs", "spotMs", "spotMf", "spotCf", "avoidCs", "avoidMs", "avoidMf", "avoidCf", "disarmCs", "disarmMs", "disarmMf", "disarmCf"]);
  const gear = { documentName: "Item", type: "gear", _source: { system: { usable: true, actions: [{ id: "y", kind: "message", when: "" }] } } };
  assert.ok(!prepareActionsPanel(gear).rows[0].when.options.some(o => o.value === "spotCs"));
});

test("buildTrapForm: three rolls with a tier, a test and a modifier, four results each, fields named after the data", () => {
  const tests = [{ label: "Skills", options: [{ value: "skill:dodge", label: "Dodge" }] }];
  const stored = [{ id: "message-spotCs", when: "spotCs", kind: "message", message: "Seen." }, { id: "i1", when: "spotCs", kind: "injury" }, { id: "i2", when: "avoidMf", kind: "injury" }];
  const panelOf = () => ({ rows: stored.map((action, index) => ({ index })) });
  const form = buildTrapForm(trap({ a: row({ notice: { test: "skill:dodge", difficulty: -5 }, when: "inspected", results: { spotMs: { then: "disarm", learn: true } }, actions: stored }) }, { tier: 3, spotTier: 4, disarmTier: 1, kind: "rigged", disarmModifier: 4, avoidModifier: -2, after: "unarmed", unarmed: true }), "system.trap", { localize: (key) => key, tests, panelOf, storedOf: () => stored });
  assert.strictEqual(form.base, "system.trap");
  assert.strictEqual(form.behavior.prefix, "system.trap.behaviors.a");
  assert.strictEqual(form.actionsPath, "system.trap.behaviors.a.actions");
  assert.ok(form.behavior.whenOptions.some(option => option.value === "inspected" && option.selected), "is inspected is a trigger of a trap");
  assert.deepStrictEqual(form.steps.map(step => step.step), ["spot", "avoid", "disarm"]);
  const [spot, avoid, disarm] = form.steps;
  assert.deepStrictEqual([spot.tierName, avoid.tierName, disarm.tierName], ["system.trap.spotTier", "system.trap.tier", "system.trap.disarmTier"]);
  assert.deepStrictEqual([spot.tierOptions, avoid.tierOptions, disarm.tierOptions].map(options => options.find(option => option.selected).value), [4, 3, 1]);
  assert.deepStrictEqual([spot.modifierName, spot.modifier, avoid.modifier, disarm.modifier], ["system.trap.behaviors.a.notice.difficulty", -5, -2, 4]);
  assert.strictEqual(spot.test.groups[0].options[0].selected, true);
  assert.deepStrictEqual(spot.results.map(result => result.slot), ["spotCs", "spotMs", "spotMf", "spotCf"]);
  assert.deepStrictEqual(spot.results.map(result => result.thenOptions.find(option => option.selected).value), ["end", "disarm", "caught", "caught"], "the stored route, else the default one");
  assert.deepStrictEqual(spot.results.map(result => result.learn), [true, true, true, false]);
  assert.strictEqual(spot.results[0].message, "Seen.");
  assert.deepStrictEqual(spot.results[0].panel.rows, [{ index: 1 }], "the message is the line of the result, the other actions are its list");
  assert.deepStrictEqual(avoid.results[2].panel.rows, [{ index: 2 }]);
  assert.deepStrictEqual(avoid.results[0].thenOptions.map(option => option.value), ["end", "caught", "disarm"], "the second roll only goes forward");
  assert.deepStrictEqual(form.afterOptions.map(option => option.value), ["stays", "unarmed", "spent"]);
  assert.deepStrictEqual([form.unarmed, form.kindOptions.find(option => option.selected).value], [true, "rigged"]);
  const gone = buildTrapForm(trap({ a: row({ notice: { test: "skill:gone", difficulty: 0 } }) }), "system", { localize: (key) => key, tests, panelOf: () => ({}) });
  assert.deepStrictEqual(gone.steps[0].test.unknown, { value: "skill:gone", label: "skill:gone", selected: true }, "a test the list lost is kept");
});

test("buildTrapForm: a folded result says in one line where it leads and what it does; what the sheet has open stays open", () => {
  const stored = [{ id: "message-avoidMf", when: "avoidMf", kind: "message", message: "Snap!" }, { id: "i", when: "avoidMf" }, { id: "e", when: "avoidMf" }, { id: "off", when: "avoidMf" }];
  const rows = [{ index: 0 }, { index: 1, label: "Action", injury: { name: { value: "Crushed shin" } } }, { index: 2, label: "Action", injury: null, effectName: "Held" }, { index: 3, label: "Off", disabled: true }];
  const form = buildTrapForm(trap({ a: row({ actions: stored, results: { avoidMf: { then: "caught", learn: true } } }) }), "system", { localize: (key) => key, tests: [], panelOf: () => ({ rows }), storedOf: () => stored, open: new Set(["avoidMf"]) });
  const results = form.steps.flatMap(step => step.results);
  assert.deepStrictEqual(results.filter(result => result.learnName === null).map(result => result.slot), ["disarmCs", "disarmMs", "disarmMf", "disarmCf"]);
  assert.strictEqual(results.find(result => result.slot === "avoidMf").summary, 'SCARMARK.Trap.then.caught, SCARMARK.Trap.learns, Crushed shin, Held, "Snap!"');
  assert.deepStrictEqual(results.filter(result => result.open).map(result => result.slot), ["avoidMf"]);
  assert.strictEqual(form.flowOpen, false);
});

test("buildTrapForm of a trap with no stored behavior shows one with the defaults of its kind, which the first change makes", () => {
  const options = { localize: (key) => key, tests: [], panelOf: () => ({}) };
  const empty = buildTrapForm(trap({}), "system", options);
  assert.deepStrictEqual([empty.behaviorId, empty.behavior.prefix, empty.behavior.whenOptions.find(option => option.selected).value], ["main", "system.behaviors.main", "crossed"]);
  assert.strictEqual(buildTrapForm(trap({}, { kind: "rigged" }), "system.trap", options).behavior.whenOptions.find(option => option.selected).value, "inspected");
});

test("pickedUpItemData with defused: a rigged item comes back without its trap; trapPartsData lists the parts of the item the trap was made from", () => {
  const source = { name: "Chest", system: { parts: [{ id: "p1", name: "Lid", quantity: 1 }], partData: { p1: { type: "gear", name: "Lid" } } } };
  const actor = { name: "Chest (set)", img: "c.png", system: { ...placedTrapSystem(trap({}, { kind: "rigged", tier: 2 }), { source }) } };
  assert.strictEqual(pickedUpItemData(actor).system.isTrap, true);
  assert.strictEqual(pickedUpItemData(actor, { defused: true }).system.isTrap, false);
  assert.strictEqual(pickedUpItemData(actor).system.trap.tier, 2);
  assert.deepStrictEqual(trapPartsData(actor), [{ part: { id: "p1", name: "Lid", quantity: 1 }, snapshot: { type: "gear", name: "Lid" } }]);
  assert.deepStrictEqual(trapPartsData({ system: { source: {} } }), [], "a trap made in the sidebar has no parts");
});

test("inspectedRows: a container sets off its behavior whatever its when; an item only its is-inspected one", () => {
  const system = trap({ a: row({ when: "crossed" }), b: row({ when: "inspected" }) });
  assert.deepStrictEqual(inspectedRows(system, { container: true }).map(([id]) => id), ["a", "b"]);
  assert.deepStrictEqual(inspectedRows(system).map(([id]) => id), ["b"]);
  assert.deepStrictEqual(inspectedRows({}), []);
});

test("spendsAfterCatch: only a spent trap is spent after it caught somebody", () => {
  assert.deepStrictEqual(["stays", "spent", undefined].map(spendsAfterCatch), [false, true, false]);
});

test("buildTrapForm of a container: no region, kind, disarm or triggers in the form", () => {
  const form = buildTrapForm(trap({ a: row() }, { after: "spent" }), "system.trap", { localize: (key) => key, tests: [], panelOf: () => ({}), container: true });
  assert.strictEqual(form.container, true);
  assert.strictEqual(form.behavior.showPause, false);
  assert.strictEqual(form.behavior.whenOptions.find(option => option.selected).value, "crossed", "its row is read as it is: a container ignores its trigger");
  assert.strictEqual(buildTrapForm(trap({ a: row() }), "system.trap", { localize: (key) => key, tests: [], panelOf: () => ({}) }).container, false);
});

test("the passable setting goes with the trap: onto the map, and back into an item (a pit that cannot be passed stays one)", () => {
  const pit = placedTrapSystem(trap({}, { passable: false }), { placerUuid: null });
  assert.strictEqual(pit.passable, false);
  const item = pickedUpItemData({ name: "Pit", img: "", system: { ...pit, description: "", source: {} } });
  assert.strictEqual(item.system.trap.passable, false);
  assert.strictEqual(buildTrapForm(trap({}, { passable: false }), "system.trap", { localize: key => key, tests: [], panelOf: () => ({}), container: false }).passable, false);
  assert.strictEqual(buildTrapForm(trap({}, {}), "system.trap", { localize: key => key, tests: [], panelOf: () => ({}), container: false }).passable, true, "old data: passable");
});

test("withKnown and withoutKnown: one more who knows the trap (once), one fewer, the old list untouched", () => {
  const list = ["Actor.a"];
  assert.deepStrictEqual(withKnown(list, "Actor.b"), ["Actor.a", "Actor.b"]);
  assert.deepStrictEqual(withKnown(list, "Actor.a"), ["Actor.a"], "not twice");
  assert.deepStrictEqual(withKnown(undefined, "Actor.a"), ["Actor.a"]);
  assert.deepStrictEqual(withKnown(list, ""), ["Actor.a"], "no one");
  assert.deepStrictEqual(withoutKnown(["Actor.a", "Actor.b"], "Actor.a"), ["Actor.b"]);
  assert.deepStrictEqual(list, ["Actor.a"]);
});


test("momentActions: the actions of the triggers of a moment, all run as goes off", () => {
  const plain = { id: "p", when: "goesOff" };
  const seen = { id: "n", when: "noticed" };
  const spotted = { id: "s", when: "spottedCrit" };
  const caught = { id: "c", when: "caughtCrit" };
  const actions = [plain, seen, spotted, caught];
  assert.deepStrictEqual(momentActions(actions, ["goesOff"]).map(a => a.id), ["p"]);
  assert.deepStrictEqual(momentActions(actions, ["goesOff", "caughtCrit"]), [plain, { id: "c", when: "goesOff" }]);
  assert.deepStrictEqual(momentActions(actions, ["noticed", "spottedCrit"]), [{ id: "n", when: "goesOff" }, { id: "s", when: "goesOff" }], "a critical success says what it noticed too, and the plain goes-off actions do not run");
  assert.deepStrictEqual(momentActions(actions, []), []);
  assert.deepStrictEqual(momentActions(undefined, ["goesOff"]), []);
});

test("a placed trap and the item it becomes again keep the spot tier", () => {
  const placed = placedTrapSystem(trap({}, { spotTier: 3, tier: 1 }));
  assert.strictEqual(placed.spotTier, 3);
  assert.strictEqual(pickedUpItemData({ name: "N", img: "i", system: { ...placed, description: "" } }).system.trap.spotTier, 3);
});

test("spotRoll: Perception by default; the chance of the spot tier around an average score", () => {
  assert.deepStrictEqual(spotRoll("", 0, 0), { test: "attribute:per", modifier: 60, multiplier: 2, floor: 5 });
  assert.deepStrictEqual(spotRoll(undefined, -20, 3), { test: "attribute:per", modifier: -10, multiplier: 2, floor: 5 });
  assert.deepStrictEqual(spotRoll("attribute:int", 5, 5), { test: "attribute:int", modifier: -10, multiplier: 2, floor: 5 });
  assert.deepStrictEqual(spotRoll("skill:Tracking", 5, 3), { test: "skill:Tracking", modifier: 15, multiplier: 0.4, floor: 5 });
  assert.deepStrictEqual(spotRoll("skill:Tracking", 0, 9), { test: "skill:Tracking", modifier: -15, multiplier: 0.4, floor: 5 }, "a tier out of range stays in range");
});

test("isArmed: a trap with a behavior; one with none is harmless", () => {
  assert.strictEqual(isArmed(trap({ a: row() })), true);
  assert.strictEqual(isArmed(trap({})), false, "no behavior, nothing to go off");
  assert.strictEqual(isArmed(trap({ a: row() }, { knownBy: ["Actor.mara"] })), true, "a trap that somebody knows is still armed for the rest");
});

// ---- a rigged item has only two triggers
import { TRAP_WHEN_RIGGED, TRAP_WHEN_TRUE } from "../module/config/index.mjs";
import { migrateTrapSettings as migrateRigged, pickedUpRows as pickedRows } from "../module/rules/index.mjs";

test("a rigged item is opened or taken: only those two triggers; a true trap has the steps of its region and no 'is picked up'", () => {
  assert.deepStrictEqual(Object.keys(TRAP_WHEN_RIGGED), ["inspected", "pickedUp"]);
  assert.ok(!("pickedUp" in TRAP_WHEN_TRUE) && "crossed" in TRAP_WHEN_TRUE && "inspected" in TRAP_WHEN_TRUE);
});

test("an older rigged item whose behavior waits for a step is 'is inspected' now; a true trap is left alone", () => {
  assert.strictEqual(migrateRigged({ kind: "rigged", behaviors: { a: { when: "crossed" } } }).behaviors.a.when, "inspected");
  assert.strictEqual(migrateRigged({ kind: "rigged", behaviors: { b: { when: "pickedUp" } } }).behaviors.b.when, "pickedUp");
  assert.strictEqual(migrateRigged({ kind: "trap", behaviors: { a: { when: "crossed" } } }).behaviors.a.when, "crossed");
});

test("the 'is picked up' behaviors: only those whose trigger is is-picked-up", () => {
  const rows = pickedRows({ behaviors: { a: { when: "pickedUp" }, c: { when: "inspected" } } });
  assert.deepStrictEqual(rows.map(([id]) => id), ["a"]);
});

test("triggerOf: a trigger of the other kind of trap (the kind was changed afterwards) reads as the first one the kind offers", () => {
  assert.strictEqual(triggerOf({ kind: "rigged" }, { when: "crossed" }), "inspected");
  assert.strictEqual(triggerOf({ kind: "rigged" }, { when: "pickedUp" }), "pickedUp");
  assert.strictEqual(triggerOf({ kind: "trap" }, { when: "pickedUp" }), "crossed");
  assert.strictEqual(triggerOf({}, { when: "stopped" }), "stopped");
  assert.strictEqual(inspectedRows(trap({ a: row({ when: "crossed" }) }, { kind: "rigged" })).length, 1, "it goes off when opened, as its form shows");
});

test("unarmed goes onto the map as it is set; back in an inventory a rigged item stays unarmed and a true trap can be set again", () => {
  const taken = (kind) => pickedUpItemData({ name: "N", img: "i", system: { ...placedTrapSystem(trap({ a: row() }, { kind, unarmed: true })) } }).system.trap.unarmed;
  assert.strictEqual(placedTrapSystem(trap({}, { unarmed: true })).unarmed, true);
  assert.strictEqual(taken("rigged"), true);
  assert.strictEqual(taken("trap"), false);
});

test("buildTrapForm leaves out what does nothing: who and pause of a rigged item, the disarm roll at disarm tier 0", () => {
  const formOf = (fields, rowFields = {}) => buildTrapForm(trap({ a: row(rowFields) }, fields), "system", { localize: (key) => key, tests: [], panelOf: () => ({}) });
  const rigged = formOf({ kind: "rigged", disarmTier: 2 });
  assert.deepStrictEqual([rigged.behavior.whoOptions, rigged.behavior.showPause], [null, false]);
  assert.strictEqual(rigged.behavior.whenOptions.find(option => option.selected).value, "inspected", "the trigger it really has");
  assert.deepStrictEqual(rigged.steps.map(step => step.rolls), [true, true, true]);
  const free = formOf({ disarmTier: 0 });
  assert.ok(free.behavior.whoOptions.length > 0 && free.behavior.showPause);
  assert.deepStrictEqual(free.steps.map(step => step.rolls), [true, true, false]);
  assert.strictEqual(free.steps[2].tierOptions[0].label, "0 - SCARMARK.Trap.noRoll");
  assert.strictEqual(free.steps[0].tierOptions[2].label, "2 - SCARMARK.Trap.tierName.2 (45 %)");
  assert.strictEqual(formOf({}, { notice: { test: "skill:dodge", difficulty: 0 } }).steps[0].tierOptions[2].label, "2 - SCARMARK.Trap.tierName.2 (45 %)", "a skill shows the same chance as an attribute");
});
