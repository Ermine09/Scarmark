/** Wound rolls: the Shock Roll and the free "other damage" roll. */
import { fieldNumber, fieldValue } from "../form-fields.mjs";
import { isFemale } from "../../rules/index.mjs";
import { FLAGS } from "../../constants.mjs";
import { SHOCK_FALLBACK_PCT, DAMAGE_ASPECTS } from "../../config/index.mjs";
import { outcomeLabel, testCard, speak, cardHtml } from "../chat.mjs";
import { rollD100, shockRollTarget } from "./shared.mjs";

/**
 * Shock Roll: d100 against 2 x Condition % (capped at 95), so
 * Condition 25 % is 50 / 50 and every point closer to 0 makes it harder.
 * Endurance decides WHEN you get to the edge (the size of the Condition pool),
 * not how long you last there. The strike card asks for it after each new
 * wound once Condition is at 25 % or less; the Combat tab's Shock button rolls
 * the same test (also for poison, overdose ...). Outcomes:
 *   CS -> grit your teeth: no more Shock Rolls this combat (flag per combat)
 *   S  -> fights on
 *   F  -> out of the fight: falls Prone, no attack and no active defense, conscious
 *   CF -> unconscious
 */
export async function rollShock(actor) {
  if (!actor) return;
  const pct = actor.system.condition?.pct ?? SHOCK_FALLBACK_PCT;
  const target = shockRollTarget(actor, pct);
  const { roll, level, note } = await rollD100(target, actor, ["shock"]);
  const resultKey = { cs: "shockGrit", ms: "shockStands", mf: isFemale(actor) ? "shockDownedF" : "shockDowned", cf: "shockUnconscious" }[level];

  await speak(actor, testCard({
    title: `${actor.name} - ${game.i18n.localize("SCARMARK.Combat.shockTitle")} (${game.i18n.localize("SCARMARK.Condition")} ${pct} %)`,
    target,
    roll: roll.total,
    level,
    label: `${outcomeLabel(level)} &middot; ${game.i18n.localize(`SCARMARK.Combat.${resultKey}`)}`,
    note
  }), { rolls: [roll] });

  try {
    if (level === "mf") await actor.toggleStatusEffect("prone", { active: true });
    else if (level === "cf") await actor.toggleStatusEffect("unconscious", { active: true });
    else if ((level === "cs") && game.combat) await actor.setFlag(FLAGS.scope, FLAGS.shockGrit, game.combat.id);
  } catch (err) {
    console.warn("Scarmark | could not apply the Shock Roll result", err);
  }
  return true;
}

/**
 * "Other Weapon Damage" roll: a free damage roll (Num d6 + additional impact),
 * tagged with a chosen aspect, posted to chat.
 */
export async function rollOtherDamage(actor) {
  const aspectOptions = Object.entries(DAMAGE_ASPECTS)
    .map(([key, label]) => `<option value="${key}">${game.i18n.localize(label)}</option>`)
    .join("") + `<option value="other">${game.i18n.localize("SCARMARK.Combat.aspectOther")}</option>`;

  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize("SCARMARK.Combat.damageTitle") },
    content: `
      <div class="form-group">
        <label>${game.i18n.localize("SCARMARK.Combat.numDice")}</label>
        <input type="number" name="dice" value="1" min="1" step="1" autofocus />
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("SCARMARK.Combat.aspect")}</label>
        <select name="aspect">${aspectOptions}</select>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("SCARMARK.Combat.additionalImpact")}</label>
        <input type="number" name="impact" value="${actor?.system?.mods?.impact ?? 0}" step="1" />
      </div>`,
    ok: {
      label: game.i18n.localize("SCARMARK.Combat.roll"),
      callback: (event, button) => ({
        dice: fieldNumber(button.form, "dice", 1),
        aspect: fieldValue(button.form, "aspect"),
        impact: fieldNumber(button.form, "impact", 0)
      })
    },
    rejectClose: false
  });
  if (!result) return;

  const dice = Math.max(1, Math.trunc(result.dice));   // Foundry rejects "1.5d6"
  const impact = Math.trunc(result.impact);
  const roll = await new Roll(`${dice}d6 ${impact < 0 ? "-" : "+"} ${Math.abs(impact)}`).evaluate();
  const aspectLabel = result.aspect === "other"
    ? game.i18n.localize("SCARMARK.Combat.aspectOther")
    : game.i18n.localize(DAMAGE_ASPECTS[result.aspect]);
  await speak(actor, cardHtml({ title: `${game.i18n.localize("SCARMARK.Combat.damageTitle")} - ${aspectLabel}` }), { rolls: [roll] });
}
