/** The Scarmark Combatant and Combat classes: the initiative roll, the turn order and the round a combatant joined in. The sidebar tracker and modules built on it (Combat Tracker Dock) use these. */

import { findSkillByName } from "../skills.mjs";
import { FLAGS } from "../../constants.mjs";
import { INITIATIVE_SKILL, INITIATIVE_DIE, INITIATIVE_TIE_ATTRIBUTE } from "../../config/index.mjs";
import { compareInitiative } from "../../rules/index.mjs";

/** What compareInitiative needs of a combatant. */
const orderOf = (c) => ({ id: c.id, initiative: c.initiative, tie: c.actor?.system?.attributes?.[INITIATIVE_TIE_ATTRIBUTE]?.effective ?? 0 });

/** The Initiative skill ESL a combatant adds to its roll. */
export const initiativeEsl = (combatant) => (combatant.actor ? findSkillByName(combatant.actor, INITIATIVE_SKILL) : null)?.system?.esl ?? 0;

/** Register the document classes. Called at init time (CONFIG is ready then). */
export function registerScarmarkCombatant() {
  const BaseCombatant = CONFIG.Combatant.documentClass;
  class ScarmarkCombatant extends BaseCombatant {
    getInitiativeRoll() {
      return new Roll(`${INITIATIVE_DIE} + ${initiativeEsl(this)}`);
    }

    /** Remember the round the combatant joined in; one added before the start fights from round 1. */
    async _preCreate(data, options, user) {
      if ((await super._preCreate(data, options, user)) === false) return false;
      const left = this.token?.getFlag(FLAGS.scope, FLAGS.leftCombat);
      const round = left && left.combat === this.parent?.id ? left.round : Math.max(this.parent?.round ?? 0, 1);
      this.updateSource({ [`flags.${FLAGS.scope}.${FLAGS.joinedRound}`]: round });
    }
  }
  CONFIG.Combatant.documentClass = ScarmarkCombatant;

  const BaseCombat = CONFIG.Combat.documentClass;
  class ScarmarkCombat extends BaseCombat {
    /** No `this` here: it is passed to Array#sort as it is. */
    _sortCombatants(a, b) {
      return compareInitiative(orderOf(a), orderOf(b));
    }
  }
  CONFIG.Combat.documentClass = ScarmarkCombat;
}
