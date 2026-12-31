/**
 * What the item tooltip shows: a header (icon, name, type, quantity), badges for the unusual states and a few sections (facts, tables, bars, lists), then the notes. Pure: no Foundry globals; the text comes through the `context` functions, so the Node tests can check it.
 *
 * Only what is worth a glance is shown: a flag that is off, a specialization of 0 or a total equal to the single value is left out; unlimited uses are not a fact (the Usable badge says it).
 */
import { ownWeight, itemWeight, contentsWeight, containerFill, directChildren, isLimitedUse, kindOf, asksTarget, isFinishedAction, effectFlags, changesOf, stripHtml, averageDurability, loadToShed, loadRoom, severityKey, isFemale, isPolearm, hasHook, isArmorPiercing, shownDuration } from "../rules/index.mjs";
import { ITEM_TYPES_WITHOUT_ICON, ASPECT_LETTERS, RANGE_PENALTY, ACTION_TRIGGER_OUTCOME, ACTION_TRIGGERS, ACTION_OUTCOMES, ACTION_TARGETS, ACTION_TARGET_SELF, ACTION_TARGET_RANGE, ACTION_DEFAULTS, ACTION_KINDS, ACTION_KIND_EFFECT, ACTION_KIND_TEST, ACTION_KIND_ALTER, ACTION_KIND_MESSAGE, ACTION_KIND_REMOVE, ACTION_KIND_INJURY, ACTION_KIND_TABLE, ACTION_KIND_ADD_REGION, ACTION_KIND_MACRO, ACTION_KIND_CHANGE, ACTION_CHANGE_ABOUT, EFFECT_TARGET_CHARACTER, ROLL_OUTCOME_KEY_PREFIX } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { formatNumber, durabilityText } from "./format.mjs";
import { fillText } from "./inventory-view.mjs";

const ASPECTS = Object.keys(ASPECT_LETTERS);
const BANDS = Object.keys(RANGE_PENALTY);
const NOTES_LIMIT = 400;
/** Fractions of the original durability / of the capacity where the bar changes colour. */
const BAR_OK = 0.5;
const BAR_LOW = 0.25;
const BAR_FULL = 0.8;

/** Text of a rich-text (HTML) description: tags removed, block ends become line breaks, the common entities decoded. */
export const plainText = (html) => stripHtml(html, { blocks: true });

const clip = (text, limit = NOTES_LIMIT) => (text.length > limit ? `${text.slice(0, limit)}…` : text);

/** The numbers of an aspect or range band table; "-" for a missing value and for -1 (not available). */
const cells = (table, keys) => keys.map(key => (table?.[key] === -1 ? "-" : formatNumber(table?.[key])));

/** How full something is, 0 to 1; null when there is nothing to compare with. */
const ratio = (value, whole) => (whole > 0 ? Math.max(0, Math.min(1, value / whole)) : null);

/** The states of an item that earn a badge, in the order they are shown: its text (from the lang key), the tone and when it applies (to the item and its system data). */
const BADGES = [
  [(t) => t("rune"), "gold", (item, sys) => sys.rune],
  [(t) => t("artifact"), "gold", (item, sys) => !sys.rune && sys.artifact?.active],
  [(t) => t("attuned"), "gold", (item, sys) => (sys.rune || sys.artifact?.active) && sys.artifact?.attuned],
  [(t) => t("shield"), "info", (item, sys) => item.type === "weapon" && sys.isShield],
  [(t) => t("broken"), "danger", (item, sys) => item.type === "weapon" && sys.broken],
  [(t) => t("natural"), "plain", (item, sys) => item.type === "weapon" && sys.natural],
  [(t) => t("polearm"), "info", (item) => item.type === "weapon" && isPolearm(item)],
  [(t) => t("hook"), "info", (item) => item.type === "weapon" && hasHook(item)],
  [(t) => t("armorPiercing"), "info", (item) => (item.type === "weapon" || item.type === "missile") && isArmorPiercing(item)],
  [(t) => t("concealed"), "muted", (item, sys) => item.type === "weapon" && sys.concealed && !isPolearm(item)],
  [(t) => t("notEquipped"), "muted", (item, sys) => (item.type === "weapon" || item.type === "missile") && sys.equipped === false],
  [(t) => t("natural"), "plain", (item, sys) => item.type === "armor" && sys.natural],
  [(t) => t("rigid"), "info", (item, sys) => item.type === "armor" && sys.rigid],
  [(t) => t("fireproof"), "info", (item, sys) => item.type === "armor" && sys.fireproof],
  [(t) => t("notWorn"), "muted", (item, sys) => item.type === "armor" && sys.worn === false],
  [(t) => t("trap"), "danger", (item, sys) => item.type === "gear" && sys.isTrap],
  [(t) => t("magic"), "gold", (item, sys) => item.type === "missile" && sys.magic],
  [(t) => t("consumable"), "plain", (item, sys) => sys.consumable],
  // Limited uses are a fact ("Uses left"), which already says the item is usable.
  [(t) => t("usable"), "plain", (item, sys) => sys.usable && !isLimitedUse(sys)],
  [(t) => t("notCarried"), "muted", (item, sys) => sys.carried === false]
];

/** The badges of an item: only the states worth a glance, then the container it is in. */
function itemBadges(item, items, t) {
  const sys = item.system ?? {};
  const badges = BADGES.filter(([, , applies]) => applies(item, sys)).map(([text, tone]) => ({ text: text(t), tone }));
  if (sys.container) badges.push({ text: t("storedIn", { name: items.find(i => i.id === sys.container)?.name ?? t("unknown") }), tone: "muted" });
  return badges;
}

/** The badges an injury adds after the common ones. */
function injuryBadges(item, sys, t, label) {
  return [
    sys.heavyBleeding && { text: t("bleeding"), tone: "danger" },
    sys.vital && { text: label(isFemale(item.parent) ? "vitalFemale" : "vital", sys.vital), tone: "danger" },
    sys.arrowhead && { text: t("arrowhead"), tone: "danger" },
    sys.treated && { text: t("treated"), tone: "plain" }
  ].filter(Boolean);
}

/** The list of sections of a tooltip being built: `facts` adds label/value pairs (blank values are left out), `table` a table, `add` any other section. */
function sectionList() {
  const sections = [];
  return {
    sections,
    add: (section) => sections.push(section),
    facts(...entries) {
      const shown = entries.filter(([, value]) => value != null && value !== "").map(([name, value]) => ({ label: name, value: String(value) }));
      if (!shown.length) return;
      // Facts that follow each other are one block: one gap and one divider, not one per group.
      const last = sections.at(-1);
      if (last?.type === "facts") last.items.push(...shown);
      else sections.push({ type: "facts", items: shown });
    },
    table: (head, ...rows) => sections.push({ type: "table", head, rows: rows.map(([name, values]) => ({ label: name, cells: values })) })
  };
}

/** The associated skill of a weapon or missile as a fact: its name and the specialization with its sign; "" without a skill. */
const skillFact = (sys, label) => (sys.associatedSkill ? `${label("skill", sys.associatedSkill)}${sys.specialization ? ` ${sys.specialization > 0 ? "+" : ""}${sys.specialization}` : ""}` : "");

/** The class of a rune or an artifact joins the main facts of its item (a missile has its own magic class). */
const classFactOf = (item, sys, t) => ((sys.rune || sys.artifact?.active) && item.type !== "missile" ? [[t("class"), sys.artifact?.class]] : []);

const weaponSections = (out, { item, sys, t, label }) => {
  out.facts([t("durability"), sys.quality], [t("attack"), sys.attack], [t("defense"), sys.defense], [t("skill"), skillFact(sys, label)], ...classFactOf(item, sys, t));
  out.table(ASPECTS.map(key => label("aspect", key)), [t("impact"), cells(sys.impact, ASPECTS)]);
};

const armorSections = (out, { sys, t, label, coverageLabel }) => {
  out.facts([t("layer"), label("armorLayer", sys.layer)]);
  const weakest = averageDurability(sys);
  const share = ratio(weakest, sys.originalQuality);
  if (share !== null) out.add({ type: "bar", label: t("durability"), text: durabilityText(weakest, sys.originalQuality), ratio: share, tone: share > BAR_OK ? "ok" : (share > BAR_LOW ? "warn" : "danger") });
  else out.facts([t("durability"), durabilityText(weakest, sys.originalQuality)]);
  out.table(ASPECTS.map(key => label("aspect", key)), [t("protection"), cells(sys.protection, ASPECTS)]);
  const places = [...(sys.coverage ?? [])].map(entry => coverageLabel(entry)).join(", ");
  if (places) out.add({ type: "text", label: t("locations"), value: places });
};

const injurySections = (out, { sys, t, label, placeLabel, dateText }) => {
  out.facts([t("severity"), label("severity", severityKey(sys.woundLevel))], [t("wound"), sys.woundLevel], [t("daysLeft"), sys.healMode ? "" : sys.daysLeft ?? sys.healDays], [t("woundedOn"), dateText(sys.woundedAt)], [t("aspect"), label("cause", sys.aspect)], [t("place"), placeLabel(sys.bodyPart, sys.side)]);
};

const missileSections = (out, { sys, t, label }) => {
  out.facts([t("durability"), sys.quality], [t("velocity"), label("velocity", sys.velocity)], [t("aspect"), label("aspect", sys.aspect)], [t("skill"), skillFact(sys, label)], [t("class"), sys.magic ? sys.spellClass : ""]);
  out.table(BANDS.map(key => label("band", key)), [t("range"), cells(sys.range, BANDS)], [t("impact"), cells(sys.impact, BANDS)]);
};

const containerSections = (out, { item, items, t, showContents }) => {
  const fill = containerFill(items, item);
  const share = fill.capacity === null ? null : ratio(fill.used, fill.capacity);
  out.add({ type: "bar", label: t("contents"), text: `${fillText(fill)} kg`, ratio: share, tone: fill.over ? "danger" : (share !== null && share > BAR_FULL ? "warn" : "ok") });
  if (!showContents) return;
  const stored = directChildren(items, item.id);
  if (stored.length) out.add({ type: "list", rows: stored.map(i => ({ name: i.name, value: `×${formatNumber(i.system?.quantity ?? 1)}` })) });
  else out.add({ type: "text", label: "", value: t("empty") });
};

/** Gear and every other type: toxicity and the uses left, then the class of a rune or an artifact. */
const gearSections = (out, { item, sys, t }) => {
  out.facts([t("toxicity"), sys.consumable && sys.toxicity > 0 ? sys.toxicity : ""], [t("uses"), sys.usable && isLimitedUse(sys) ? sys.uses : ""], ...classFactOf(item, sys, t));
};

/** The sections of the main part of each item type; the badges that go with them are in injuryBadges. */
const TYPE_SECTIONS = { weapon: weaponSections, armor: armorSections, injury: injurySections, missile: missileSections, container: containerSections };

/** Weight and value: the total follows the single value in brackets only when it differs (quantity, or the contents of a container). */
function weightValueFacts(out, item, sys, items, t) {
  const worth = (each, total, show) => (total === undefined || Number(total) === Number(each) ? show(each) : `${show(each)} (= ${show(total)})`);
  const kg = (value) => `${formatNumber(value)} kg`;
  const totalWeight = item.type === "container" ? ownWeight(item) + contentsWeight(items, item.id) : itemWeight(item);
  out.facts(
    [t("weight"), sys.weight === undefined ? "" : worth(sys.weight, totalWeight, kg)],
    [t("value"), sys.value ? worth(sys.value, sys.totalValue, formatNumber) : ""]
  );
}

/** What the item actually does right now: its enabled effects, and its enabled actions that fire on their own (an action chained after a test's outcome is that test's business, not a separate trigger to show here). */
function effectActionLists(out, item, sys, t, label, effectChanges) {
  const effects = (item.effects?.contents ?? item.effects ?? []).filter(effect => !effect.disabled);
  // A poison or a disease says what it does: under each effect, one row per change ("Movement = 0").
  const detailed = item.type === "injury" && (sys.aspect === "poison" || sys.aspect === "disease") && effectChanges;
  if (effects.length) out.add({ type: "list", label: t("effects"), rows: effects.flatMap(effect => [{ name: effect.name, value: "" }, ...(detailed ? effectChanges(effect) : [])]) });
  // An unnamed action has nothing to show by at a glance; it still shows in the Actions tab.
  const actions = (sys.actions ?? []).filter(action => !action.disabled && action.name && action.when !== ACTION_TRIGGER_OUTCOME);
  if (actions.length) out.add({ type: "list", label: t("actions"), rows: actions.map(action => ({ name: action.name, value: label("trigger", action.when) })) });
}

/**
 * @param {object} item the inventory item ({id, type, name, img, system}, effects: an array or an EmbeddedCollection)
 * @param {object[]} items every item of the same actor (for the container and its contents)
 * @param {{t: (key: string, data?: object) => string, typeLabel?: (type: string) => string, label?: (group: string, key: string) => string, coverageLabel?: (entry: object) => string, showDescription?: boolean, showContents?: boolean}} context
 *        t looks up SCARMARK.Tooltip.<key>; typeLabel names an item type; label names a skill, aspect, band or velocity key; coverageLabel names an armor coverage entry; showDescription adds the (normally hidden) description of a gear item to the notes; showContents (default true) lists what a container holds
 * @returns {{title: string, img: string, subtitle: string, quantity: string, badges: {text: string, tone: string}[], sections: object[], notes: string}}
 *          sections: {type: "facts", items: {label, value}[]} | {type: "table", head: string[], rows: {label, cells: string[]}[]} | {type: "bar", label, text, ratio, tone} | {type: "list", rows: {name, value}[]} | {type: "text", label, value}
 */
export function itemTooltip(item, items, { t, typeLabel = (type) => type, label = (group, key) => key, coverageLabel = (entry) => entry.type, placeLabel = () => "", dateText = () => "", effectChanges = null, showDescription = false, showContents = true }) {
  const sys = item.system ?? {};
  const quantity = Number(sys.quantity ?? 1);
  const badges = itemBadges(item, items, t);
  if (item.type === "injury") badges.push(...injuryBadges(item, sys, t, label));
  const out = sectionList();
  (TYPE_SECTIONS[item.type] ?? gearSections)(out, { item, sys, items, t, label, coverageLabel, placeLabel, dateText, showContents });
  weightValueFacts(out, item, sys, items, t);
  effectActionLists(out, item, sys, t, label, effectChanges);
  const text = [sys.symptoms, sys.notes, showDescription ? plainText(sys.description) : ""].filter(Boolean).join("\n\n");
  return {
    title: item.name,
    img: ITEM_TYPES_WITHOUT_ICON.includes(item.type) ? "" : (item.img ?? ""),
    subtitle: sys.rune ? t("rune") : typeLabel(item.type),
    quantity: quantity !== 1 ? `×${formatNumber(quantity)}` : "",
    badges,
    sections: out.sections,
    notes: clip(text)
  };
}

// ---- The tooltip of one effect or one action of an item, on the Effects and Actions tabs of its sheet. The same model as an item's (header, badges, sections), so the same box shows it.

/** The number of one change as the Changes column says it: "+5", "-3", "set 15", "multiply 2". `localize` takes a full lang key. */
export function changeValueText(change, localize) {
  // A forced outcome has no number: its name says it all.
  if (String(change.key ?? "").startsWith(ROLL_OUTCOME_KEY_PREFIX)) return "";
  const type = change.type ?? "add";
  const value = String(change.value ?? "").trim();
  const number = Number(value);
  if (type === "add" && value !== "" && Number.isFinite(number)) return number >= 0 ? `+${number}` : `${number}`;
  return `${localize(`SCARMARK.Effect.changeType.${type}`)} ${value}`.trim();
}

/** The rows of the changes of an effect: the readable name of the stat and its number. */
export function changeRows(effect, { localize, keyLabel }) {
  return Array.from(changesOf(effect), change => ({ name: keyLabel(change.key ?? ""), value: changeValueText(change, localize) }));
}

/** How long an ongoing effect lasts: "10 minutes", or "Until removed" when it has no duration. */
function durationText(duration, { t, localize }) {
  const { value, units } = shownDuration(duration);
  return value > 0 ? `${value} ${localize(`SCARMARK.Effect.unit.${units}`)}` : t("untilRemoved");
}

/**
 * What the tooltip of an effect shows: whether it is ongoing or immediate and what it is about (character, weapon, armor), badges for a switched-off and a unique one, what it changes with the number, how long it lasts, and its description.
 *
 * @param {object} effect the effect ({name, img, disabled, duration, description, flags, system: {changes}})
 * @param {{t: (key: string, data?: object) => string, localize: (key: string) => string, keyLabel: (key: string) => string}} ctx t looks up SCARMARK.Tooltip.<key>, localize takes a full lang key, keyLabel names the stat a change key stands for
 */
export function effectTooltip(effect, ctx) {
  const { t, localize } = ctx;
  const flags = effectFlags(effect);
  const immediate = flags[FLAGS.immediate] === true;
  const badges = [];
  if (effect.disabled) badges.push({ text: t("off"), tone: "danger" });
  if (flags[FLAGS.unique] === true) badges.push({ text: t("unique"), tone: "info" });
  const rows = changeRows(effect, ctx);
  const sections = [rows.length ? { type: "list", label: t("changes"), rows } : { type: "text", label: "", value: t("noChanges") }];
  if (!immediate) sections.push({ type: "facts", items: [{ label: t("lasts"), value: durationText(effect.duration, ctx) }] });
  return {
    title: effect.name,
    img: effect.img ?? "",
    subtitle: `${immediate ? t("immediate") : t("ongoing")} - ${localize(`SCARMARK.EffectPicker.type.${flags[FLAGS.effectType] ?? EFFECT_TARGET_CHARACTER}`)}`,
    quantity: "",
    badges,
    sections,
    notes: clip(plainText(effect.description))
  };
}

/** The sections that say what an action does, by its kind. */
function whatItDoes(kind, action, ctx) {
  const { t, localize, lookups } = ctx;
  const named = (name) => name || t("nothing");
  const rows = (...list) => [{ type: "list", label: t("does"), rows: list }];
  switch (kind) {
    case ACTION_KIND_MESSAGE:
      return [{ type: "text", label: t("says"), value: clip(String(action.message ?? "").trim() || t("nothing")) }];
    case ACTION_KIND_TEST:
      return rows({ name: named(lookups.testName(action.test)), value: "" });
    case ACTION_KIND_REMOVE:
    case ACTION_KIND_TABLE:
    case ACTION_KIND_ADD_REGION:
    case ACTION_KIND_MACRO:
      return rows({ name: named(lookups.entryName(action)), value: "" });
    case ACTION_KIND_ALTER:
      return rows({ name: named(lookups.entryName(action)), value: action.targetItem ? localize(`TYPES.Item.${action.targetItem}`) : "" });
    case ACTION_KIND_INJURY:
      return rows({ name: named(String(action.injuryName ?? "").trim()), value: `${t("woundLevel", { n: action.woundLevel })}${action.heavyBleeding ? `, ${localize("SCARMARK.Injury.heavyBleeding")}` : ""}` });
    case ACTION_KIND_CHANGE:
      return rows({ name: localize(ACTION_CHANGE_ABOUT[action.about]?.label ?? ACTION_CHANGE_ABOUT.character.label), value: t("immediate") }, ...changeRows({ changes: action.changes }, ctx));
    case ACTION_KIND_EFFECT:
      return rows({ name: named(lookups.effectName(action.effect)), value: "" }, ...lookups.effectChanges(action.effect));
    default:
      return [];
  }
}

/**
 * What the tooltip of an action shows: its name, its kind, when it is set off (and on whom, when it asks), what it does (the effect with what it changes, the test, the message, the injury ...), and badges for a switched-off one and one that names nothing yet.
 *
 * @param {object} action the stored action
 * @param {object} ctx t, localize and keyLabel as for effectTooltip; format fills a full lang key; lookups: effectName(ref), effectChanges(ref) (rows), entryName(action), testName(value), actionName(id): the names the stored uuids and ids stand for ("" when unknown)
 */
export function actionTooltip(action, ctx) {
  const { t, localize, format, lookups } = ctx;
  const kind = ACTION_KINDS[kindOf(action)] ? kindOf(action) : ACTION_KIND_EFFECT;
  const trigger = ACTION_TRIGGERS[action.when];
  const badges = [];
  if (action.disabled) badges.push({ text: t("off"), tone: "danger" });
  if (!isFinishedAction(action)) badges.push({ text: t("unfinished"), tone: "danger" });

  let when = t("notSet");
  if (action.when === ACTION_TRIGGER_OUTCOME) {
    const outcome = ACTION_OUTCOMES[action.outcome];
    when = format("SCARMARK.Action.whenAfter", { test: lookups.actionName(action.outcomeOf) || "?", outcome: outcome ? localize(outcome.label) : "?" });
  } else if (trigger) {
    when = localize(trigger.label);
  }
  const facts = [{ label: t("when"), value: when }];
  if (trigger && !trigger.chained && asksTarget(action.when, action)) facts.push({ label: t("on"), value: `${localize((ACTION_TARGETS[action.on] ?? ACTION_TARGETS[ACTION_TARGET_SELF]).label)}${action.on === ACTION_TARGET_RANGE ? ` (${t("tiles", { n: action.range ?? ACTION_DEFAULTS.range })})` : ""}` });
  return {
    title: action.name || localize("SCARMARK.Action.unnamed"),
    img: "",
    subtitle: localize(ACTION_KINDS[kind].label),
    quantity: "",
    badges,
    sections: [{ type: "facts", items: facts }, ...whatItDoes(kind, action, ctx)],
    notes: ""
  };
}

/** A box with only a title, sections and notes. */
const plainModel = (title, sections, notes = "") => ({ title, subtitle: "", badges: [], sections, notes });

/**
 * The box of the (i) of a skill row: the attributes the skill is built on and its sunsign bonuses (the description, trusted HTML of the lang files, is added by the helper).
 *
 * @param {{name: string, system: {attribute1: string, attribute2: string, attribute3: string, sunsignBonuses?: {sunsign: string, bonus: number}[]}}} skill
 * @param {{localize: (key: string) => string, attributeLabel: (key: string) => string, sunsignLabel: (key: string) => string}} ctx
 */
export function skillTooltip(skill, { localize, attributeLabel, sunsignLabel }) {
  const attributes = [skill.system.attribute1, skill.system.attribute2, skill.system.attribute3].filter(Boolean).map(attributeLabel).join(" / ");
  const bonuses = (skill.system.sunsignBonuses ?? []).map(({ sunsign, bonus }) => `${sunsignLabel(sunsign)} +${bonus}`).join(", ") || "-";
  return plainModel(skill.name, [{ type: "facts", items: [{ label: localize("SCARMARK.Skill.attributes"), value: attributes }, { label: localize("SCARMARK.Skill.sunsignBonuses"), value: bonuses }] }]);
}

/**
 * The box of the Wound Level of a sheet header: one row per injury, its severity and Wound Level (heavy bleeding said), or "No injuries".
 *
 * @param {number} wl the actor's Wound Level
 * @param {{name: string, system: {woundLevel: number, heavyBleeding: boolean}}[]} injuries
 * @param {{t: Function, localize: (key: string) => string, severityLabel: (woundLevel: number) => string}} ctx
 */
export function woundsTooltip(wl, injuries, { t, localize, severityLabel }) {
  const rows = injuries.map(injury => ({
    name: injury.name,
    value: [severityLabel(injury.system.woundLevel), t("woundLevel", { wl: injury.system.woundLevel }), injury.system.heavyBleeding ? localize("SCARMARK.Injury.heavyBleeding") : ""].filter(Boolean).join(", ")
  }));
  const section = rows.length ? { type: "list", label: "", rows } : { type: "text", label: "", value: t("noInjuries") };
  return plainModel(`${localize("SCARMARK.WL")} ${wl ?? 0}`, [section]);
}

/**
 * The box of the Burden of a sheet header: the load against the capacity, and the kg to put down for a lighter burden (rules/derived.mjs loadToShed) or, without a burden, how much more can be carried (rounded down to 0.1 kg).
 *
 * @param {{kg: number, capacity: number, pct: number}} load the derived system.load
 * @param {number} burden the derived system.burden
 * @param {{t: Function, localize: (key: string) => string, format: (key: string, data: object) => string}} ctx
 */
export function burdenTooltip(load, burden, { t, localize, format }) {
  const shed = loadToShed(load.kg, load.capacity);
  const room = loadRoom(load.kg, load.capacity);
  const living = (load.passengers ?? []).reduce((sum, passenger) => sum + passenger.kg, 0);
  return plainModel(`${localize("SCARMARK.Burden")} ${burden ?? 0}`, [{ type: "facts", items: [
    { label: t("carried"), value: format("SCARMARK.Combat.loadFormat", { kg: Math.round(load.kg * 10) / 10, capacity: load.capacity, pct: load.pct }) },
    ...(living ? [{ label: t("livingLoad"), value: t("kg", { kg: Math.round(living * 10) / 10 }) }] : []),
    shed ? { label: t("burdenShed"), value: t("kg", { kg: shed }) } : { label: t("burdenRoom"), value: t("kg", { kg: room }) }
  ] }], localize("SCARMARK.BurdenHint"));
}
