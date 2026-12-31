// Fixtures for the sheets whose context is not an actor sheet's or an item's: the shop actor, the trap actor and the effect sheet. Each is built from the real pure view model (view/trap-view.mjs, view/effect-sheet-view.mjs) or by hand from what its template reads, "full" with every branch on and "empty" with none.
import { buildContext } from "./fixtures.mjs";
import { SCARMARK } from "../../module/config.mjs";
import { SYSTEM_ID } from "../../module/constants.mjs";
import { SHOP_ITEM_TYPES, REGION_WHEN, REGION_WHO } from "../../module/config/index.mjs";
import { buildTrapForm } from "../../module/view/trap-view.mjs";
import { buildEffectTypes } from "../../module/view/effects-view.mjs";
import { buildEffectSheet } from "../../module/view/effect-sheet-view.mjs";

const t = (key) => `{${key}}`;
const typeLabel = (key) => `SCARMARK.Shop.itemType.${key}`;

/** What the shop sheet adds to the context of an actor sheet (sheets/actor-shop-sheet.mjs _prepareContext). */
export function shopContext(Sheet, variant, partId) {
  const full = variant === "full";
  const ruleView = (names, tags, min, max) => ({ names, tags, types: SHOP_ITEM_TYPES.map((key, index) => ({ key, label: typeLabel(key), checked: full && index === 0 })), minPrice: min, maxPrice: max });
  const percents = { sell: full ? 120 : "", buy: full ? 50 : "" };
  return {
    ...buildContext(Sheet, variant, partId),
    hideGearSummary: true,
    openNow: full,
    subtitleField: { name: "system.keeper.greeting", label: "SCARMARK.Shop.keeper.greeting", value: full ? "Welcome <b>!</b>" : "" },
    system: {
      hours: { from: full ? 8 : 0, to: full ? 18 : 0 },
      barter: full,
      buys: { all: full },
      sellPercent: full ? 110 : 100,
      buyPercent: full ? 40 : 50,
      keeper: { description: full ? "<p>A fat man</p>" : "", haggle: full ? 5 : 0, greeting: full ? "Welcome" : "" }
    },
    goods: full ? [
      { id: "g1", name: "Rope", img: "icons/g1.svg", type: "gear", quantity: 3, value: 12, hidden: true, notForSale: false, infinite: false, price: 15 },
      { id: "g2", name: "Axe <b>", img: "icons/g2.svg", type: "weapon", quantity: 1, value: 40, hidden: false, notForSale: true, infinite: true, price: "" }
    ] : [],
    sellsView: ruleView(full ? "rope, axe" : "", full ? "tool" : "", full ? 1 : "", full ? 100 : ""),
    buysView: { ...ruleView(full ? "gem" : "", "", "", ""), all: full },
    found: full ? [{ uuid: "Compendium.x.Item.1", name: "Rope", img: "icons/g1.svg", type: "gear", typeLabel: typeLabel("gear"), value: 12, inShop: false }, { uuid: "Compendium.x.Item.2", name: "Axe", img: "icons/g2.svg", type: "weapon", typeLabel: typeLabel("weapon"), value: 40, inShop: true }] : [],
    foundCount: full ? 2 : 0,
    foundNew: full ? 1 : 0,
    foundRule: full,
    typeChoices: SHOP_ITEM_TYPES.map(key => ({ key, label: typeLabel(key) })),
    typeRows: full ? [{ type: SHOP_ITEM_TYPES[0], index: 0, ...percents, types: SHOP_ITEM_TYPES.map((key, index) => ({ key, label: typeLabel(key), selected: index === 0 })) }] : [],
    speciesRows: full ? [{ species: "Elf", index: 0, ...percents }] : [],
    speciesChoices: full ? ["Elf", "Dwarf"] : [],
    characterRows: full ? [{ uuid: "Actor.c1", name: "Aldric", index: 0, ...percents, characters: [{ uuid: "Actor.c1", name: "Aldric", selected: true }] }] : [],
    serviceRows: full ? [{ index: 0, name: "Lodging <i>", description: "A bed", price: 5, quantity: -1 }] : []
  };
}

/** A trap actor's sheet context: the trap form of view/trap-view.mjs. Full: a result with a message and two more actions (one switched off), and the list of who knows it as the GM edits it. */
export function trapContext(variant) {
  const full = variant === "full";
  const stored = full ? [
    { id: "message-spotMf", when: "spotMf", kind: "message", message: "Ouch <b>" },
    { id: "a1", when: "spotMf", kind: "injury" },
    { id: "a2", when: "spotMf", kind: "effect", disabled: true }
  ] : [];
  const row = { when: Object.keys(REGION_WHEN)[0], who: Object.keys(REGION_WHO)[0], pause: full, notice: { test: full ? "attribute:agl" : "", difficulty: full ? 10 : 0 } };
  const tests = [{ label: "Attributes", options: [{ value: "attribute:agl", label: "Agility" }] }];
  const panelOf = () => ({ rows: stored.map((action, index) => ({ index, label: `Action ${action.id}`, whatLabel: action.kind, disabled: action.disabled === true })) });
  const system = { kind: "trap", shape: "circle", size: full ? 3 : 1, after: full ? "unarmed" : "stays", unarmed: full, tier: 2, spotTier: 1, disarmTier: 3, behaviors: { b1: row } };
  return {
    document: { img: "icons/trap.svg", name: full ? "Pit <trap>" : "", system: { description: full ? "Deep" : "" } },
    trap: buildTrapForm(system, "system", { localize: t, tests, panelOf, storedOf: () => stored, editable: full }),
    canEditKnown: full,
    knownList: full ? [{ uuid: "Actor.a", name: "Aldric" }, { uuid: "Actor.m", name: "Mara" }] : [],
    knownCandidates: full ? [{ uuid: "Actor.b", name: "Bran" }] : [],
    known: "",
    canPickUp: full
  };
}

/** The context of the effect sheet: the view model of a library effect with every kind of field, and an empty one. */
export function effectContext(variant) {
  const full = variant === "full";
  const effect = {
    name: full ? "Tonic <b>" : "",
    img: "icons/effect.svg",
    description: full ? "<p>Strong</p>" : "",
    flags: { [SYSTEM_ID]: full ? { unique: true, kind: "immediate" } : {} },
    system: { changes: full ? [{ key: "system.attributes.str.base", type: "add", value: 2, priority: null, phase: "initial" }, { key: "system.mods.skill.Vitality", type: "multiply", value: 1.5, priority: null, phase: "initial" }] : [] }
  };
  const picker = buildEffectTypes({ ...effect, parent: null }, { localize: t, skillNames: ["Vitality"] });
  return { ...buildEffectSheet(effect, { picker, localize: t, onItem: false, parentType: "", tests: [], library: [] }), canSyncChildren: full, config: SCARMARK };
}
