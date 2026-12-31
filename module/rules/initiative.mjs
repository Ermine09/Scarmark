/** Turn order and the per-combatant fatigue count of a combat. Pure; used by helpers/combat/combatant.mjs and round.mjs. */

/**
 * Sort order of two combatants: higher initiative first (one not rolled yet goes last), then the higher tie attribute, then the id so the order never flickers.
 *
 * @param {{initiative: number|null, tie: number, id: string}} a
 * @param {{initiative: number|null, tie: number, id: string}} b
 * @returns {number}
 */
export function compareInitiative(a, b) {
  const rolled = (c) => Number.isFinite(c.initiative) ? c.initiative : -Infinity;
  if (rolled(a) !== rolled(b)) return rolled(b) - rolled(a);
  return (b.tie - a.tie) || String(a.id).localeCompare(String(b.id));
}

/**
 * Whether `round` is a round in which a combatant tires: every `interval`-th round it has fought, counting the one it joined in (joined in 1: 5, 10; joined in 4: 8, 13).
 *
 * @param {number} round the round of the combat
 * @param {number} joinedRound the first round the combatant fought in
 * @param {number} interval
 * @returns {boolean}
 */
export function isFatigueRound(round, joinedRound, interval) {
  const fought = round - joinedRound + 1;
  return fought > 0 && fought % interval === 0;
}
