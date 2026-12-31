/** The on-hit effects of a weapon (a poisoned blade) at the strike: when the weapon wounds, each spends a charge and the strike card offers its test to the target; the poison's toxicity goes on the target first, then the target rolls and, if it fails, gets the poison's effect. */
import { onHitEffects, isFailure, toxicityEffectData } from "../../rules/index.mjs";
import { byGender } from "../i18n.mjs";
import { cardButton } from "./card-buttons.mjs";
import { spendOnHitCharge } from "./gm-update.mjs";
import { rollActionTest } from "../item-actions.mjs";
import { applyLibraryEffect, stampEffectData } from "../effect-library.mjs";
import { currentWorldTime } from "../world-time.mjs";
import { itemCopyData } from "../item-library.mjs";
import { esc } from "../escape.mjs";
import { say, actorName } from "../chat.mjs";

/**
 * The card buttons for the on-hit effects of the weapon that wounded: one "<effect>: roll the test" button per effect that still has a charge. Each spends a charge now (a resisted poison is used up too). Call it only for a wound that got through the armor.
 *
 * @param {Item|null} weapon the weapon or missile that struck
 * @param {Actor} victim the one struck
 * @returns {Promise<string>} the buttons' HTML ("" when there are none)
 */
export async function onHitButtons(weapon, victim) {
  let buttons = "";
  for (const poison of onHitEffects(weapon?.effects?.contents)) {
    const effect = weapon.effects.get(poison.id);
    if (!(await spendOnHitCharge(effect))) continue;
    buttons += cardButton("poison", { victim: victim.uuid, name: poison.name, test: poison.test, effect: poison.failEffect, toxicity: poison.toxicity }, esc(game.i18n.format("SCARMARK.CombatAuto.poisonTest", { poison: poison.name })));
  }
  return buttons;
}

/**
 * What a failed test puts on the target: the poison is an injury item (a copy of it with its effects, as a swallowed poison is) or a library effect. A target that already carries the injury of that poison (a copy of the same item, told by the source the copy keeps) is left as it is: one injury per poison. Whether the target is poisoned by it; null when the uuid no longer resolves.
 */
async function putOn(victim, uuid) {
  const entry = await fromUuid(uuid);
  if (entry?.documentName !== "Item") return applyLibraryEffect(victim, uuid);
  if (victim.items.some(item => item.type === "injury" && item._stats?.compendiumSource === uuid)) return true;
  const [created] = await victim.createEmbeddedDocuments("Item", [{ ...itemCopyData(entry), _stats: { compendiumSource: uuid } }]);
  return Boolean(created);
}

/** The toxicity effect of the poison on the target, the same Vitality effect a drinker gets (null when the poison has no toxicity). */
async function putToxicity(victim, data) {
  if (!(data.toxicity?.value > 0)) return null;
  const name = game.i18n.format("SCARMARK.Effect.toxicityName", { item: data.toxicity.name || data.name });
  const [created] = await victim.createEmbeddedDocuments("ActiveEffect", [stampEffectData(toxicityEffectData({ name, img: "icons/svg/poison.svg", toxicity: data.toxicity.value }), { now: currentWorldTime() })]);
  return created ?? null;
}

/**
 * The target rolls the test of an on-hit effect from the strike card; the toxicity goes on first and weighs on the roll; a failure (a miss or a critical failure) puts the poison on the target: its injury, or an effect.
 *
 * @param {Actor} victim
 * @param {{name: string, test: string, effect: string, toxicity?: {value: number, name: string}|null}} data the button payload
 * @returns {Promise<boolean>} whether the test was rolled (the button then stays off)
 */
export async function rollOnHit(victim, data) {
  // The order: the wound got through (the button exists only then), the toxicity of the poison weighs on the target, the target rolls (with that penalty), and only a failure poisons.
  const toxic = await putToxicity(victim, data);
  const result = await rollActionTest(victim, data.test);
  if (!result) {
    // The test could not be rolled (the target has no such skill, the user was told) and the button stays: take the toxicity back so pressing it again does not stack it.
    if (toxic) await toxic.delete();
    return false;
  }
  if (!isFailure(result.level)) return true;
  const applied = data.effect ? await putOn(victim, data.effect) : null;
  const key = applied
    ? byGender(victim, "SCARMARK.CombatAuto.poisonFailed", "SCARMARK.CombatAuto.poisonFailedF")
    : byGender(victim, "SCARMARK.CombatAuto.poisonFailedNoEffect", "SCARMARK.CombatAuto.poisonFailedNoEffectF");
  await say(victim, key, { actor: actorName(victim.name), poison: data.name });
  return true;
}
