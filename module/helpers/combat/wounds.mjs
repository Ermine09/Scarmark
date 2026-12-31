/** Adding a wound and what the victim's Condition means afterwards. */

import { FLAGS } from "../../constants.mjs";
import { SHOCK_THRESHOLD } from "../../config/index.mjs";
import { shockRollTarget } from "../dice/shared.mjs";
import { cardButton } from "./card-buttons.mjs";
import { speak, cardHtml, cardLine, actorName } from "../chat.mjs";

/** The line of the notes of a wound that says who made it happen ("Způsobil(a): Mara"); "" when nobody is named. */
export const causedByNote = (name) => (name ? game.i18n.format("SCARMARK.InjuryNote.causedBy", { name }) : "");

/**
 * Add an Injury item to the struck target (the Add Wound button of a strike card) and check what its Condition means afterwards.
 * @param {{target: string, name: string, woundLevel: number, heavyBleeding: boolean, vital?: string, notes: string, aspect?: string, bodyPart?: string, side?: string, severed?: boolean}} woundData  payload built by strike.mjs describeWound
 */
export async function addWound(woundData) {
  const target = fromUuidSync(woundData.target);
  if (!target) return;
  await createInjury(target, woundData);
  ui.notifications.info(`${woundData.name} → ${target.name}`);
  await conditionAftermath(target, { newWound: true });
  return true;
}

/**
 * Put an Injury item on an actor: the one place that makes an injury, for the Add Wound button of a strike card and for the apply-injury action. Its healing clock starts when it is made (foundry/injury-hooks.mjs); the actor's Wound Level and Condition follow from the item. What the new wound means for the Condition is conditionAftermath, which the caller runs.
 *
 * @param {Actor} actor who is wounded
 * @param {{name: string, woundLevel: number, heavyBleeding?: boolean, vital?: string, notes?: string, aspect?: string, bodyPart?: string, side?: string, severed?: boolean}} wound
 * @returns {Promise<Item>} the injury
 */
export async function createInjury(actor, wound) {
  const [injury] = await actor.createEmbeddedDocuments("Item", [{
    name: wound.name,
    type: "injury",
    system: {
      woundLevel: wound.woundLevel, heavyBleeding: wound.heavyBleeding ?? false, vital: wound.vital ?? "", notes: wound.notes ?? "",
      aspect: wound.aspect ?? "", bodyPart: wound.bodyPart ?? "", side: wound.side ?? "", severed: wound.severed ?? false,
      // What only an apply-injury action fills in; left out, the Injury model's own defaults stand.
      ...Object.fromEntries(["healMode", "healDays", "healCondition", "arrowhead", "symptoms", "contagion"].filter(key => wound[key] !== undefined).map(key => [key, wound[key]]))
    }
  }]);
  return injury;
}

/** Is this actor's Shock Roll waived for the running combat (a CS on an earlier one)? */
const hasShockGrit = (actor) => !!game.combat && (actor.getFlag(FLAGS.scope, FLAGS.shockGrit) === game.combat.id);

/**
 * What the victim's Condition means after a wound (or a bleeding tick):
 *  - Condition 0 (or a vital wound): a player character falls unconscious, any
 *    other actor dies (Dead status, defeated in the Combat tracker). A card says
 *    so; whether a PC dies is the GM's call, except for a beheading ("dead").
 *  - Condition at or below 25 % after a NEW wound: a card asks for a Shock Roll
 *    (unless a CS on an earlier Shock Roll waived them for this combat).
 * Runs on the client that added the wound (it owns the victim).
 * @param {Actor} actor
 * @param {{newWound?: boolean}} [options]
 */
export async function conditionAftermath(actor, { newWound = false } = {}) {
  const cond = actor?.system?.condition;
  if (!cond) return;

  if (cond.value <= 0) {
    const dead = cond.vital === "dead";
    const pc = actor.type === "character" && !dead;
    const statusId = pc ? "unconscious" : (CONFIG.specialStatusEffects?.DEFEATED ?? "dead");
    try {
      if (!actor.statuses?.has(statusId)) await actor.toggleStatusEffect(statusId, { active: true, overlay: !pc });
      if (!pc) {
        for (const c of game.combat?.combatants ?? []) {
          if ((c.actor === actor) && !c.defeated && c.canUserModify(game.user, "update")) await c.update({ defeated: true });
        }
      }
    } catch (err) {
      console.warn("Scarmark | could not apply the Condition 0 status", err);
    }
    const key = dead ? "conditionDead" : cond.vital === "dying" ? "conditionDying" : (pc ? "conditionOutPc" : "conditionOutNpc");
    return speak(actor, cardHtml({ title: actorName(actor.name), body: cardLine(`<b>${game.i18n.localize(`SCARMARK.CombatAuto.${key}`)}</b>`, "broken") }));
  }

  if (newWound && (cond.pct <= SHOCK_THRESHOLD * 100) && !hasShockGrit(actor)) {
    return speak(actor, cardHtml({
      title: actorName(actor.name),
      body: cardLine(game.i18n.format("SCARMARK.CombatAuto.shockRequest", { pct: cond.pct, target: shockRollTarget(actor, cond.pct) })),
      buttons: cardButton("shock", { actor: actor.uuid }, game.i18n.localize("SCARMARK.Combat.shockTitle"))
    }));
  }
}
