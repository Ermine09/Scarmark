/** Solidify group: how the tokens of a group follow the one that moved. Pure: no Foundry globals. */

/**
 * The moves of the other members of a group after one member moved: the same step when the group is only chained, the place of the mover (the leader) when it is merged.
 *
 * @param {{id: string, x: number, y: number}[]} members all members, the mover included
 * @param {string} moverId the member that moved
 * @param {{x: number, y: number}} from where it was
 * @param {{x: number, y: number}} to where it is
 * @param {boolean} merged whether the group is merged into the mover
 * @returns {{_id: string, x: number, y: number}[]}
 */
export const followMoves = (members, moverId, from, to, merged) => members
  .filter(member => member.id !== moverId)
  .map(member => ({ _id: member.id, x: merged ? to.x : member.x + to.x - from.x, y: merged ? to.y : member.y + to.y - from.y }));
