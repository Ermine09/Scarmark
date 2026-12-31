/** "Of your choice" at work: before an effect goes on a character, ask the player what it is about. An item effect (gear, weapon, armor, wound) goes on one of the character's items of its kind; an effect that names "a skill" or "an attribute of your choice" gets the one picked (rules/effect-picks.mjs). */
import { ATTRIBUTES, EFFECT_TYPE_OF_ITEM, INJURY_CAUSES } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { picksOf, withPicks, itemKindOf, keyOf, effectFlags } from "../rules/index.mjs";
import { pickOne, pickItemToAlter } from "./alterations.mjs";
import { splitOneUnit } from "./inventory.mjs";
import { skillsOf } from "./skills.mjs";
import { collator } from "./i18n.mjs";
import { warn } from "./notify.mjs";

/** The item types an item effect of one kind goes on (gear: gear, missile, container). */
const itemTypesOf = (kind) => Object.keys(EFFECT_TYPE_OF_ITEM).filter(type => EFFECT_TYPE_OF_ITEM[type] === kind);

/** What the player can pick of each kind on this actor: its skills (by key; a language by its own stored key, not the key of Language - Other that every language answers to) and its attributes. */
const CHOICES = {
  skill: (actor) => skillsOf(actor).map(skill => ({ value: skill.language ? skill.key : keyOf(skill), label: skill.name })).sort((a, b) => collator().compare(a.label, b.label)),
  attribute: (actor) => Object.keys(ATTRIBUTES).filter(key => actor.system?.attributes?.[key]).map(key => ({ value: key, label: game.i18n.localize(ATTRIBUTES[key].label) }))
};

/** Ask for one pick of a kind; null when the dialog was closed or the actor has nothing of that kind (the user is told). */
async function pickRef(actor, kind, effectName) {
  const options = CHOICES[kind](actor);
  if (!options.length) {
    warn("SCARMARK.Effect.pickNothing", { actor: actor.name, effect: effectName });
    return null;
  }
  return pickOne({
    title: game.i18n.format("SCARMARK.Effect.pickTitle", { effect: effectName, actor: actor.name }),
    label: game.i18n.localize(`SCARMARK.Effect.pickLabel.${kind}`),
    ok: game.i18n.localize("SCARMARK.Effect.pickOk"),
    options
  });
}

/**
 * Where an effect put on a character really goes, and with what: the character itself (the placeholders replaced by what the player picked), or the item of the character the player picked for an item effect (one unit split off a stack first, as the alter action does).
 *
 * @param {Actor} actor the character the effect is put on
 * @param {object} data the effect data
 * @returns {Promise<{document: Actor|Item, data: object}|null>} null when a dialog was closed or there was nothing to pick (the user is told)
 */
export async function placeEffect(actor, data) {
  const kind = itemKindOf(data);
  if (kind) {
    // A wound effect may be limited to one kind of wound (blunt, piercing...): only those are offered, and the dialog says which.
    const aspect = kind === "wound" && effectFlags(data)[FLAGS.woundAspect] in INJURY_CAUSES ? effectFlags(data)[FLAGS.woundAspect] : "";
    const kindLabel = game.i18n.localize(`SCARMARK.EffectPicker.type.${kind}`);
    const picked = await pickItemToAlter(actor, itemTypesOf(kind), data.name, aspect ? `${kindLabel} (${game.i18n.localize(INJURY_CAUSES[aspect]).toLowerCase()})` : kindLabel, aspect);
    const item = picked ? await splitOneUnit(actor, picked.id) : null;
    return item ? { document: item, data } : null;
  }
  const picked = {};
  for (const pick of picksOf(data)) {
    const ref = await pickRef(actor, pick, data.name);
    if (!ref) return null;
    picked[pick] = ref;
  }
  return { document: actor, data: Object.keys(picked).length ? withPicks(data, picked) : data };
}
