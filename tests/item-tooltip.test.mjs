// The item tooltip: header, badges and sections of each kind of item, what is left out, and the plain text of a description.
import { test } from "node:test";
import assert from "node:assert";
import { itemTooltip, effectTooltip, actionTooltip, changeValueText, plainText, skillTooltip, woundsTooltip, burdenTooltip } from "../module/view/item-tooltip.mjs";

const t = (key, data) => (data ? `${key}(${data.name})` : key);
const context = { t, typeLabel: (type) => `<${type}>`, label: (group, key) => `${group}:${key}` };
const item = (id, type, system = {}, name = id) => ({ id, type, name, img: `${id}.png`, system });
const facts = (model) => Object.fromEntries(model.sections.filter(s => s.type === "facts").flatMap(s => s.items.map(i => [i.label, i.value])));
const badges = (model) => model.badges.map(b => b.text);
const list = (model, label) => model.sections.find(s => s.type === "list" && s.label === label)?.rows;
const act = (fields) => ({ id: "a", name: "", disabled: false, when: "used", ...fields });

test("plainText: tags removed, block ends become line breaks, entities decoded", () => {
  assert.strictEqual(plainText("<p>One &amp; two</p><p>Three<br>four &lt;5&gt;</p>"), "One & two\nThree\nfour <5>");
  assert.strictEqual(plainText(null), "");
  assert.strictEqual(plainText("<p></p><p></p><p></p><p>x</p>"), "x");
});

test("the header: name, icon, type, and the quantity only when it is not 1", () => {
  const rope = itemTooltip(item("g", "gear", { quantity: 3, weight: 0.5, totalWeight: 1.5 }, "Rope"), [], context);
  assert.deepStrictEqual([rope.title, rope.img, rope.subtitle, rope.quantity], ["Rope", "g.png", "<gear>", "×3"]);
  assert.strictEqual(itemTooltip(item("g", "gear", { quantity: 1 }), [], context).quantity, "");
  assert.strictEqual(itemTooltip(item("g", "gear", {}), [], context).quantity, "", "a missing quantity counts as 1");
  assert.strictEqual(itemTooltip(item("g", "gear", { quantity: null }), [], context).quantity, "", "so does a null one");
});

test("weight and value: the total follows in brackets only when it differs; nothing is shown for a value of 0", () => {
  const many = facts(itemTooltip(item("g", "gear", { quantity: 3, weight: 0.5, totalWeight: 1.5, value: 2, totalValue: 6 }), [], context));
  assert.deepStrictEqual([many.weight, many.value], ["0.5 kg (= 1.5 kg)", "2 (= 6)"]);
  const one = facts(itemTooltip(item("g", "gear", { quantity: 1, weight: 0.5, totalWeight: 0.5, value: 0, totalValue: 0 }), [], context));
  assert.deepStrictEqual([one.weight, one.value], ["0.5 kg", undefined]);
});

test("badges show only the unusual: a flag that is off, a carried item and an item on the person show nothing", () => {
  assert.deepStrictEqual(badges(itemTooltip(item("g", "gear", { carried: true, container: "" }), [], context)), []);
  const bag = item("bag", "container", {}, "Bag");
  const odd = itemTooltip(item("x", "gear", { carried: false, container: "bag", consumable: true, usable: true, rune: true, artifact: { attuned: true, class: 3 } }), [bag], context);
  assert.deepStrictEqual(badges(odd), ["rune", "attuned", "consumable", "usable", "notCarried", "storedIn(Bag)"]);
  assert.deepStrictEqual(badges(itemTooltip(item("y", "gear", { container: "gone" }), [bag], context)), ["storedIn(unknown)"]);
  assert.strictEqual(odd.subtitle, "rune");
  assert.strictEqual(facts(odd).class, "3");
});

test("an artifact is a badge with its class; toxicity shows only for a consumable that has some", () => {
  const artifact = itemTooltip(item("a", "gear", { artifact: { active: true, attuned: false, class: 2 } }), [], context);
  assert.deepStrictEqual([badges(artifact), facts(artifact).class], [["artifact"], "2"]);
  assert.strictEqual(facts(itemTooltip(item("p", "gear", { consumable: true, toxicity: 4 }), [], context)).toxicity, "4");
  assert.strictEqual(facts(itemTooltip(item("p", "gear", { consumable: true, toxicity: 0 }), [], context)).toxicity, undefined);
});

test("a weapon: durability, attack, defense and the skill with its specialization; impact as a table; -1 is a dash; shield and broken are badges", () => {
  const sword = itemTooltip(item("w", "weapon", { quality: 12, attack: 2, defense: 1, impact: { blunt: 0, edged: 6, piercing: -1, fire: 2 }, associatedSkill: "close", specialization: 2, isShield: true, broken: true }), [], context);
  assert.deepStrictEqual([facts(sword).durability, facts(sword).attack, facts(sword).defense, facts(sword).skill], ["12", "2", "1", "skill:close +2"]);
  assert.deepStrictEqual(badges(sword), ["shield", "broken"]);
  const table = sword.sections.find(s => s.type === "table");
  assert.deepStrictEqual(table.head, ["aspect:blunt", "aspect:edged", "aspect:piercing", "aspect:fire"]);
  assert.deepStrictEqual(table.rows, [{ label: "impact", cells: ["0", "6", "-", "2"] }]);
  const plain = itemTooltip(item("w", "weapon", { quality: 5, associatedSkill: "close", specialization: 0, impact: {} }), [], context);
  assert.strictEqual(facts(plain).skill, "skill:close");
  assert.deepStrictEqual(badges(plain), []);
});

test("armor: layer, protection table, locations, and a durability bar that changes colour", () => {
  const armor = (quality) => itemTooltip(item("a", "armor", { quality, originalQuality: 10, layer: 4, protection: { blunt: 2, edged: 3, piercing: 1, fire: 0 }, coverage: [{ type: "head", side: "" }, { type: "arm", side: "left" }] }), [], { ...context, coverageLabel: (e) => `${e.side || "both"} ${e.type}` });
  const worn = armor(5);
  assert.strictEqual(facts(worn).layer, "armorLayer:4");
  assert.deepStrictEqual(worn.sections.find(s => s.type === "bar"), { type: "bar", label: "durability", text: "5/10", ratio: 0.5, tone: "warn" });
  assert.deepStrictEqual([armor(9).sections.find(s => s.type === "bar").tone, armor(2).sections.find(s => s.type === "bar").tone], ["ok", "danger"]);
  assert.deepStrictEqual(worn.sections.find(s => s.type === "table").rows, [{ label: "protection", cells: ["2", "3", "1", "0"] }]);
  assert.deepStrictEqual(worn.sections.find(s => s.type === "text"), { type: "text", label: "locations", value: "both head, left arm" });
  // Without an original durability there is nothing to compare with: a plain fact.
  assert.strictEqual(facts(itemTooltip(item("b", "armor", { quality: 5 }), [], context)).durability, "5/-");
});

test("a missile: velocity, aspect, skill, magic class, and range and impact per band", () => {
  const bow = itemTooltip(item("m", "missile", { quality: 3, velocity: "high", aspect: "piercing", associatedSkill: "missile", range: { short: 10, medium: 20, long: 40, extreme: 80 }, impact: { short: 5, medium: 4, long: 3, extreme: -1 }, magic: true, spellClass: 2 }), [], context);
  assert.deepStrictEqual([facts(bow).velocity, facts(bow).aspect, facts(bow).skill, facts(bow).class], ["velocity:high", "aspect:piercing", "skill:missile", "2"]);
  assert.deepStrictEqual(badges(bow), ["magic"]);
  const table = bow.sections.find(s => s.type === "table");
  assert.deepStrictEqual(table.head, ["band:short", "band:medium", "band:long", "band:extreme"]);
  assert.deepStrictEqual(table.rows, [{ label: "range", cells: ["10", "20", "40", "80"] }, { label: "impact", cells: ["5", "4", "3", "-"] }]);
});

test("a container: total weight includes the contents, a fill bar, and the items stored in it one per row", () => {
  const bag = item("bag", "container", { quantity: 1, weight: 1, totalWeight: 1, maxCapacity: 10 }, "Bag");
  const items = [bag, item("c1", "gear", { container: "bag", quantity: 2, weight: 1.5 }, "Coin"), item("c2", "gear", { container: "bag", weight: 0.5 }, "Gem")];
  const model = itemTooltip(bag, items, context);
  assert.strictEqual(facts(model).weight, "1 kg (= 4.5 kg)");
  assert.deepStrictEqual(model.sections.find(s => s.type === "bar"), { type: "bar", label: "contents", text: "3.5 / 10 kg", ratio: 0.35, tone: "ok" });
  assert.deepStrictEqual(model.sections.find(s => s.type === "list").rows, [{ name: "Coin", value: "×2" }, { name: "Gem", value: "×1" }]);
  assert.deepStrictEqual(itemTooltip(item("e", "container", { maxCapacity: 5 }), [], context).sections.find(s => s.type === "text"), { type: "text", label: "", value: "empty" });
  const full = itemTooltip(item("f", "container", { maxCapacity: 1 }), [item("f", "container", { maxCapacity: 1 }), item("h", "gear", { container: "f", weight: 3 })], context);
  assert.strictEqual(full.sections.find(s => s.type === "bar").tone, "danger");
});

test("the notes: a disease shows its symptoms before its notes", () => {
  const disease = item("d", "injury", { aspect: "disease", symptoms: "Fever", notes: "Caught in the port" });
  assert.strictEqual(itemTooltip(disease, [], context).notes, "Fever\n\nCaught in the port");
  assert.strictEqual(itemTooltip(item("e", "injury", { aspect: "disease", symptoms: "Cough" }), [], context).notes, "Cough");
});

test("the notes: the description is added only when asked for, and the text is cut at 400 characters", () => {
  const gear = item("x", "gear", { notes: "red", description: "<p>Long</p>" });
  assert.strictEqual(itemTooltip(gear, [], context).notes, "red");
  assert.strictEqual(itemTooltip(gear, [], { ...context, showDescription: true }).notes, "red\n\nLong");
  const long = itemTooltip(item("z", "gear", { notes: "n".repeat(500) }), [], context);
  assert.strictEqual(long.notes.length, 401);
  assert.ok(long.notes.endsWith("…"));
});

test("the facts of an item are one block, and limited uses are a fact that replaces the Usable badge", () => {
  const potion = itemTooltip(item("p", "gear", { consumable: true, toxicity: 4, usable: true, uses: 2, quantity: 1, weight: 0.5, totalWeight: 0.5 }), [], context);
  assert.strictEqual(potion.sections.filter(s => s.type === "facts").length, 1);
  assert.deepStrictEqual([facts(potion).toxicity, facts(potion).uses, facts(potion).weight], ["4", "2", "0.5 kg"]);
  assert.deepStrictEqual(badges(potion), ["consumable"]);
  const endless = itemTooltip(item("l", "gear", { usable: true, uses: -1 }), [], context);
  assert.strictEqual(facts(endless).uses, undefined);
  assert.deepStrictEqual(badges(endless), ["usable"]);
  const sword = itemTooltip(item("w", "weapon", { quality: 5, attack: 1, weight: 2 }), [], context);
  assert.deepStrictEqual(sword.sections.map(s => s.type), ["facts", "table", "facts"]);
});


test("effects: only the enabled ones show, named by their own name; an item without any gets no effects section", () => {
  const gear = item("x", "gear", {});
  gear.effects = [{ name: "Keen edge", disabled: false }, { name: "Spent", disabled: true }];
  const model = itemTooltip(gear, [], context);
  assert.deepStrictEqual(list(model, "effects"), [{ name: "Keen edge", value: "" }]);
  assert.strictEqual(list(itemTooltip(item("y", "gear", {}), [], context), "effects"), undefined);
  assert.strictEqual(list(itemTooltip(item("z", "gear", {}), [], context), "effects"), undefined, "disabled-only still shows no section, not an empty one");
});

test("effects: an EmbeddedCollection (a real Item's .effects, with .contents) works the same as a plain array", () => {
  const gear = item("x", "gear", {});
  gear.effects = { contents: [{ name: "Studs", disabled: false }] };
  assert.deepStrictEqual(list(itemTooltip(gear, [], context), "effects"), [{ name: "Studs", value: "" }]);
});

test("actions: only the enabled, named ones that fire on their own show, with their trigger; disabled, unnamed and outcome-chained ones are left out", () => {
  const gear = item("x", "gear", { actions: [
    act({ name: "Soothe", when: "consumed" }),
    act({ name: "Spent", disabled: true }),
    act({ name: "" }),
    act({ name: "Clear as a bell", when: "outcome", outcomeOf: "a" })
  ] });
  assert.deepStrictEqual(list(itemTooltip(gear, [], context), "actions"), [{ name: "Soothe", value: "trigger:consumed" }]);
  assert.strictEqual(list(itemTooltip(item("y", "gear", {}), [], context), "actions"), undefined);
});
// ---- the tooltip of one effect or one action of an item (Effects and Actions tabs of its sheet)
const td = (key, data) => (data ? `${key}${JSON.stringify(data)}` : key);
const detail = {
  t: td,
  localize: (key) => key,
  format: (key, data) => `${key}${JSON.stringify(data)}`,
  keyLabel: (key) => `<${key}>`,
  lookups: {
    effectName: (reference) => ({ e1: "Glow" })[reference] ?? "",
    effectChanges: (reference) => (reference === "e1" ? [{ name: "<system.rollMods.all>", value: "+5" }] : []),
    entryName: (action) => action.remembered ?? "",
    testName: (value) => (value ? `test:${value}` : ""),
    actionName: (id) => ({ t1: "Pick the lock" })[id] ?? ""
  }
};
const effect = (fields = {}) => ({ name: "Glow", img: "glow.png", disabled: false, duration: {}, flags: { scarmark: {} }, system: { changes: [] }, ...fields });
const change = (key, value, type = "add") => ({ key, value, type });
const rowsOf = (model, label) => model.sections.find(section => section.type === "list" && section.label === label)?.rows;

test("changeValueText: a number is signed, a set and the other types say what they do", () => {
  const local = (key) => ({ "SCARMARK.Effect.changeType.override": "set", "SCARMARK.Effect.changeType.multiply": "multiply" })[key] ?? key;
  assert.deepStrictEqual([change("k", 5), change("k", "-3"), change("k", 0), change("k", "2.5")].map(entry => changeValueText(entry, local)), ["+5", "-3", "+0", "+2.5"]);
  assert.strictEqual(changeValueText(change("k", 15, "override"), local), "set 15");
  assert.strictEqual(changeValueText(change("k", 2, "multiply"), local), "multiply 2");
  assert.strictEqual(changeValueText(change("k", "", "add"), local), "SCARMARK.Effect.changeType.add", "an add with no number says only what it is");
  assert.strictEqual(changeValueText({ key: "k" }, local), "SCARMARK.Effect.changeType.add", "an older change with no type");
});

test("effectTooltip: an ongoing effect lists what it changes with the numbers and how long it lasts", () => {
  const model = effectTooltip(effect({ duration: { value: 10, units: "minutes" }, system: { changes: [change("system.rollMods.all", 5), change("system.attributes.dex.base", 15, "override")] } }), detail);
  assert.deepStrictEqual([model.title, model.img, model.subtitle], ["Glow", "glow.png", "ongoing - SCARMARK.EffectPicker.type.character"]);
  assert.deepStrictEqual(rowsOf(model, "changes"), [{ name: "<system.rollMods.all>", value: "+5" }, { name: "<system.attributes.dex.base>", value: "SCARMARK.Effect.changeType.override 15" }]);
  assert.deepStrictEqual(facts(model), { lasts: "10 SCARMARK.Effect.unit.minutes" });
  assert.deepStrictEqual(badges(model), []);
});

test("effectTooltip: no duration is until removed; switched off and unique show as badges; an immediate effect has no duration; the type is named", () => {
  const forever = effectTooltip(effect({ disabled: true, flags: { scarmark: { unique: true } } }), detail);
  assert.deepStrictEqual(badges(forever), ["off", "unique"]);
  assert.deepStrictEqual(facts(forever), { lasts: "untilRemoved" });
  const now = effectTooltip(effect({ flags: { scarmark: { immediate: true, effectType: "weapon" } }, system: { changes: [change("system.itemMods.attack", 10)] } }), detail);
  assert.strictEqual(now.subtitle, "immediate - SCARMARK.EffectPicker.type.weapon");
  assert.deepStrictEqual(facts(now), {}, "an immediate effect lasts no time");
});

test("effectTooltip: an effect with no change says so, and a description is shown as plain text, clipped", () => {
  const empty = effectTooltip(effect({ description: "<p>Does <b>nothing</b>.</p>" }), detail);
  assert.strictEqual(rowsOf(empty, "changes"), undefined);
  assert.ok(empty.sections.some(section => section.type === "text" && section.value === "noChanges"));
  assert.strictEqual(empty.notes, "Does nothing.");
  assert.ok(effectTooltip(effect({ description: "x".repeat(900) }), detail).notes.length <= 401);
});

test("actionTooltip: an add-effect action names its effect, what the effect changes, when it is set off and on whom it acts", () => {
  const model = actionTooltip(act({ name: "Glow", kind: "effect", effect: "e1", when: "used", on: "selectedToken" }), detail);
  assert.deepStrictEqual([model.title, model.subtitle], ["Glow", "SCARMARK.Action.kindEffect"]);
  assert.deepStrictEqual(facts(model), { when: "SCARMARK.Action.triggerUsed", on: "SCARMARK.Action.targetSelectedToken" });
  assert.deepStrictEqual(rowsOf(model, "does"), [{ name: "Glow", value: "" }, { name: "<system.rollMods.all>", value: "+5" }]);
  assert.deepStrictEqual(badges(model), []);
});

test("actionTooltip: an action of a trigger that asks nobody has no On line; an unnamed one says so; one that is off or names nothing is marked", () => {
  const consumed = actionTooltip(act({ kind: "effect", effect: "e1", when: "consumed" }), detail);
  assert.deepStrictEqual(Object.keys(facts(consumed)), ["when", "on"]);
  assert.strictEqual(consumed.title, "SCARMARK.Action.unnamed");
  const odd = actionTooltip(act({ kind: "effect", effect: "", disabled: true }), detail);
  assert.deepStrictEqual(badges(odd), ["off", "unfinished"]);
  assert.deepStrictEqual(rowsOf(odd, "does"), [{ name: "nothing", value: "" }]);
});

test("actionTooltip: a message shows its text, a test its name, an injury its Wound Level, a roll table the name the item remembers", () => {
  const message = actionTooltip(act({ kind: "message", message: "  It glows.  " }), detail);
  assert.deepStrictEqual(message.sections.find(section => section.type === "text"), { type: "text", label: "says", value: "It glows." });
  assert.strictEqual(actionTooltip(act({ kind: "message", message: "m".repeat(900) }), detail).sections.find(section => section.type === "text").value.length, 401);
  assert.deepStrictEqual(rowsOf(actionTooltip(act({ kind: "test", test: "skill:Swords" }), detail), "does"), [{ name: "test:skill:Swords", value: "" }]);
  assert.deepStrictEqual(rowsOf(actionTooltip(act({ kind: "injury", injuryName: "Cut", woundLevel: 3, heavyBleeding: true }), detail), "does"), [{ name: "Cut", value: 'woundLevel{"n":3}, SCARMARK.Injury.heavyBleeding' }]);
  assert.deepStrictEqual(rowsOf(actionTooltip(act({ kind: "table", rollTable: "Compendium.x.RollTable.t", remembered: "Omens" }), detail), "does"), [{ name: "Omens", value: "" }]);
  assert.deepStrictEqual(rowsOf(actionTooltip(act({ kind: "alter", alteration: "Compendium.x.a", remembered: "Sharpened", targetItem: "weapon" }), detail), "does"), [{ name: "Sharpened", value: "TYPES.Item.weapon" }]);
});

test("actionTooltip: an action that waits for a test says which test and which outcome; a test that is gone shows a question mark", () => {
  const waiting = actionTooltip(act({ kind: "message", message: "Click.", when: "outcome", outcomeOf: "t1", outcome: "cs" }), detail);
  assert.strictEqual(facts(waiting).when, 'SCARMARK.Action.whenAfter{"test":"Pick the lock","outcome":"SCARMARK.Action.outcomeCs"}');
  assert.deepStrictEqual(Object.keys(facts(waiting)), ["when"], "it acts for the trigger of its test: no On line of its own");
  assert.match(facts(actionTooltip(act({ kind: "message", message: "x", when: "outcome", outcomeOf: "gone", outcome: "nonsense" }), detail)).when, /"test":"\?","outcome":"\?"/);
});

test("actionTooltip: an unknown trigger and kind do not break it", () => {
  const strange = actionTooltip(act({ kind: "mystery", when: "someday" }), detail);
  assert.strictEqual(strange.subtitle, "SCARMARK.Action.kindEffect", "an unknown kind adds an effect, as the runner does");
  assert.strictEqual(facts(strange).when, "notSet");
});

test("skillTooltip: the three attributes and the sunsign bonuses; none is a dash", () => {
  const ctx = { localize: (key) => key, attributeLabel: (key) => key.toUpperCase(), sunsignLabel: (key) => `<${key}>` };
  const model = skillTooltip({ name: "Stealth", system: { attribute1: "dex", attribute2: "agl", attribute3: "per", sunsignBonuses: [{ sunsign: "pisces", bonus: 2 }] } }, ctx);
  assert.strictEqual(model.title, "Stealth");
  assert.deepStrictEqual(facts(model), { "SCARMARK.Skill.attributes": "DEX / AGL / PER", "SCARMARK.Skill.sunsignBonuses": "<pisces> +2" });
  assert.strictEqual(facts(skillTooltip({ name: "x", system: { attribute1: "str", attribute2: "str", attribute3: "sta" } }, ctx))["SCARMARK.Skill.sunsignBonuses"], "-");
});

test("woundsTooltip: one row per injury with its severity and Wound Level, heavy bleeding said; none says so", () => {
  const ctx = { t: (key, data) => (data ? `${key}(${data.wl})` : key), localize: (key) => key, severityLabel: (wl) => `sev${wl}` };
  const model = woundsTooltip(3, [{ name: "Cut", system: { woundLevel: 2, heavyBleeding: true } }, { name: "Bruise", system: { woundLevel: 1, heavyBleeding: false } }], ctx);
  assert.strictEqual(model.title, "SCARMARK.WL 3");
  assert.deepStrictEqual(model.sections[0].rows, [{ name: "Cut", value: "sev2, woundLevel(2), SCARMARK.Injury.heavyBleeding" }, { name: "Bruise", value: "sev1, woundLevel(1)" }]);
  assert.deepStrictEqual(woundsTooltip(0, [], ctx).sections, [{ type: "text", label: "", value: "noInjuries" }]);
});

test("burdenTooltip: what is carried, and the kg to put down for a lighter burden or the room left before one", () => {
  const ctx = { t: (key, data) => (data ? `${key}(${data.kg})` : key), localize: (key) => key, format: (key, data) => `${data.kg}/${data.capacity} ${data.pct}%` };
  const heavy = burdenTooltip({ kg: 40, capacity: 30, pct: 133 }, 2, ctx);
  assert.strictEqual(heavy.title, "SCARMARK.Burden 2");
  assert.deepStrictEqual(facts(heavy), { carried: "40/30 133%", burdenShed: "kg(4)" });
  assert.strictEqual(heavy.notes, "SCARMARK.BurdenHint");
  assert.deepStrictEqual(facts(burdenTooltip({ kg: 20.04, capacity: 30, pct: 67 }, 0, ctx)), { carried: "20/30 67%", burdenRoom: "kg(9.9)" });
});

test("badges for the states of weapons, missiles, armor and trap gear: natural, polearm, hook, armor-piercing, rigid, fireproof, not equipped, not worn", () => {
  const flags = { scarmark: { hook: true, polearm: true, armorPiercing: true } };
  const glaive = { ...item("w", "weapon", { natural: true, equipped: false, notes: "" }, "Glaive"), flags };
  assert.deepStrictEqual(badges(itemTooltip(glaive, [], context)), ["natural", "polearm", "hook", "armorPiercing", "notEquipped"]);
  assert.deepStrictEqual(badges(itemTooltip(item("a", "armor", { natural: true, rigid: true, fireproof: true, worn: false }), [], context)), ["natural", "rigid", "fireproof", "notWorn"]);
  assert.deepStrictEqual(badges(itemTooltip(item("g", "gear", { isTrap: true }), [], context)), ["trap"]);
  assert.deepStrictEqual(badges(itemTooltip(item("m", "missile", { equipped: true }, "Sling stone"), [], context)), []);
});

test("the tooltip of a wound: severity, level, days, impact, place, and a badge for what makes it worse", () => {
  const wound = { ...item("w", "injury", { woundLevel: 4, healDays: 20, aspect: "edged", bodyPart: "arm", side: "right", heavyBleeding: true, vital: "out", arrowhead: true, treated: false }, "Těžká sečná rána: Pravá paže"), parent: { system: { gender: "female" } } };
  const tip = itemTooltip(wound, [], { ...context, placeLabel: (type, side) => `${side} ${type}` });
  assert.deepStrictEqual(facts(tip), { severity: "severity:severe", wound: "4", daysLeft: "20", aspect: "cause:edged", place: "right arm" });
  assert.deepStrictEqual(badges(tip), ["bleeding", "vitalFemale:out", "arrowhead"]);
  assert.deepStrictEqual(badges(itemTooltip({ ...wound, parent: null, system: { woundLevel: 1, vital: "dying", treated: true } }, [], context)), ["vital:dying", "treated"]);
});

test("the icon: a tooltip shows it only for an item whose sheet shows it (an injury sheet has none)", () => {
  assert.strictEqual(itemTooltip(item("w", "injury", {}), [], context).img, "");
  assert.strictEqual(itemTooltip(item("g", "gear", {}), [], context).img, "g.png");
});

test("a container: the list of what it holds can be left out (the Containers tab shows it), the fill bar stays", () => {
  const bag = item("bag", "container", { quantity: 1, weight: 1, totalWeight: 1, maxCapacity: 10 }, "Bag");
  const items = [bag, item("c1", "gear", { container: "bag" }, "Coin")];
  const kinds = (options) => itemTooltip(bag, items, { ...context, ...options }).sections.map(section => section.type);
  assert.ok(kinds({}).includes("list"));
  assert.ok(!kinds({ showContents: false }).includes("list"));
  assert.ok(kinds({ showContents: false }).includes("bar"));
});

test("a poison or disease lists the changes under each effect; other injuries list the names only", () => {
  const effects = [{ name: "Paralysis", disabled: false, system: { changes: [{ key: "movement", type: "override", value: "0" }] } }];
  const effectChanges = (effect) => effect.system.changes.map(c => ({ name: c.key, value: `= ${c.value}` }));
  const make = (aspect) => ({ ...item("i", "injury", { aspect }), effects });
  assert.deepStrictEqual(list(itemTooltip(make("poison"), [], { ...context, effectChanges }), "effects"), [{ name: "Paralysis", value: "" }, { name: "movement", value: "= 0" }]);
  assert.deepStrictEqual(list(itemTooltip(make("disease"), [], { ...context, effectChanges }), "effects").length, 2);
  assert.deepStrictEqual(list(itemTooltip(make("fire"), [], { ...context, effectChanges }), "effects"), [{ name: "Paralysis", value: "" }]);
});

test("an injury shows the day it was made, and nothing when it has no time", () => {
  const dateText = (time) => (Number.isFinite(time) ? `day${time}` : "");
  assert.strictEqual(facts(itemTooltip(item("i", "injury", { woundedAt: 5 }), [], { ...context, dateText }))["woundedOn"], "day5");
  assert.strictEqual(facts(itemTooltip(item("i", "injury", {}), [], { ...context, dateText }))["woundedOn"], undefined);
});
