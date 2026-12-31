/** Moving out of turn: while a combat runs, a player may move a token of that combat only on its own turn. Pure; the hook is foundry/turn-movement.mjs. */

/**
 * Whether a move is allowed.
 *
 * @param {object} o
 * @param {boolean} o.enabled the world setting (SETTINGS.lockMovementOutOfTurn)
 * @param {boolean} o.isGM a GM moves anything at any time
 * @param {boolean} o.started whether the combat of the token's scene has started (round 1 or later)
 * @param {boolean} o.inCombat whether the token is a combatant of that combat (a token outside the fight moves freely)
 * @param {boolean} o.isCurrent whether it is that token's turn
 * @param {boolean} [o.attacked] whether that token has already attacked in this turn: it cannot slip away
 * @returns {boolean}
 */
export const mayMoveNow = ({ enabled, isGM, started, inCombat, isCurrent, attacked = false }) => !enabled || isGM || !started || !inCombat || (isCurrent && !attacked);

/**
 * Whether a token may be moved by a player for lack of Move: a token whose actor has a Move of 0 (or less) stays where it is. A GM moves anything; an actor without a Move (a pile, a chest, a trap) is not held back.
 *
 * @param {object} o
 * @param {boolean} o.isGM
 * @param {number|undefined} o.move the Move of the actor (system.move), undefined when it has none
 * @returns {boolean}
 */
export const mayMoveWithMove = ({ isGM, move }) => isGM || !Number.isFinite(move) || move > 0;
