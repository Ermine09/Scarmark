/** The arithmetic of the betting question (challenge-dialogs.mjs showStakes): coins counted per kind (the cheapest first) in a tile, and the value of a tile. Pure: no Foundry globals. A tile is `{ counts, items }`; `values` are the pfennig values of the coin kinds, the cheapest first. */

/** The coins that make up a fixed bet, the biggest kind first and the rest in the smaller ones: counts by kind, the cheapest first. */
export function startCounts(ante, values) {
  let left = ante;
  return [...values].reverse().map(value => {
    const count = Math.floor(left / value);
    left -= count * value;
    return count;
  }).reverse();
}

/** What the coins of a tile are worth in pfennigs. */
export const coinsOfTile = (tile, values) => tile.counts.reduce((sum, count, kind) => sum + count * values[kind], 0);

/** What a tile is worth in all: its coins and its items. */
export const valueOfTile = (tile, values) => coinsOfTile(tile, values) + tile.items.reduce((sum, item) => sum + item.value, 0);
