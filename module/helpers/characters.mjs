/** The characters a user can take things with (loot, piles, chests): the ones they own, their own character first. */
export function ownedCharacters() {
  const mine = game.user.character?.id;
  return game.actors.filter(actor => actor.type === "character" && actor.isOwner).sort((a, b) => (b.id === mine) - (a.id === mine));
}

/** The character that takes something out of a container actor: the one of the selected token, if the user owns it; else the user's own character (a GM has only the first, never a character picked for them). */
export function takerCharacter() {
  const selected = (canvas?.tokens?.controlled ?? []).map(token => token.actor).find(actor => actor?.type === "character" && actor.isOwner);
  if (selected) return selected;
  return game.user.isGM ? (game.user.character ?? null) : (ownedCharacters()[0] ?? null);
}

/** Every actor that is in play: the world actors and the own copies of unlinked tokens, on every scene (the canvas holds only the viewed scene, so the others come from their token documents). */
export function liveActors() {
  const actors = new Set(game.actors);
  for (const scene of game.scenes) for (const token of scene.tokens) if (!token.actorLink && token.actor) actors.add(token.actor);
  for (const token of canvas.tokens?.placeables ?? []) if (token.actor) actors.add(token.actor);
  return actors;
}

/** Everything that holds timed effects: the actors, the items they carry and the items of the world (timed modifiers of a weapon or armor). */
export function effectHolders() {
  const actors = liveActors();
  const holders = new Set(actors);
  for (const actor of actors) for (const item of actor.items) holders.add(item);
  for (const item of game.items) holders.add(item);
  return holders;
}
