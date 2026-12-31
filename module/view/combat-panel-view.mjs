/** The combatants the combat panel lists. Pure; sheets/combat-panel.mjs draws them. */

/**
 * In turn order; a player is not shown hidden ones.
 *
 * @param {{id: string, name: string, img: string, hidden: boolean, out: boolean, own: boolean, joinedRound: number}[]} fighters in turn order
 * @param {object} o
 * @param {boolean} o.isGM
 * @param {string|null} o.actingId who may act now
 * @param {number} o.round the round of the combat, 0 before the start
 * @returns {{acting: object|null, entries: object[], own: {name: string, current: boolean, round: number}[]}} `own`: the player's characters, whether each is acting and the number of the round it is fighting in (0 in a surprise round, where only the acting one is listed)
 */
export function combatPanelView(fighters, { isGM, actingId, round }) {
  const entries = fighters.filter(f => isGM || !f.hidden).map(f => ({ ...f, current: f.id === actingId }));
  const own = isGM ? [] : entries.filter(f => f.own && (round > 0 || f.current)).map(f => ({ name: f.name, current: f.current, round: round > 0 ? Math.max(round - f.joinedRound + 1, 1) : 0 }));
  return { acting: entries.find(f => f.current) ?? null, entries, own };
}

/**
 * The names of a player's own characters that bleed heavily; a GM gets none.
 *
 * @param {{name: string, isOwner: boolean, hasPlayerOwner: boolean, items: object[]}[]} actors
 * @param {boolean} isGM
 * @param {(item: object) => boolean} isBleeding
 * @returns {string[]}
 */
export const bleedingNames = (actors, isGM, isBleeding) => (isGM ? [] : actors.filter(a => a.isOwner && a.hasPlayerOwner && a.items.some(isBleeding)).map(a => a.name));

/**
 * A name that fits one line: as it is up to `max` characters; else the first word and the initials of the rest ("Name O. N."); a first word that is too long by itself is cut and ends with a dot.
 *
 * @param {string} name
 * @param {number} max
 * @returns {string}
 */
export function shortName(name, max) {
  if (name.length <= max) return name;
  const [first = "", ...rest] = name.trim().split(/\s+/);
  const initials = rest.map(word => ` ${Array.from(word)[0]}.`).join("");
  const letters = Array.from(first);
  const room = Math.max(max - initials.length, 1);
  return (letters.length > room ? `${letters.slice(0, room).join("")}.` : first) + initials;
}
