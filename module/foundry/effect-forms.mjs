/** The male and the female form of an effect's name on its bearer (rules/effect-forms.mjs): an effect put on an actor takes the form of the actor's gender, and changing an actor's gender renames its effects. */
import { nameFormUpdate } from "../rules/index.mjs";
import { withDeletions } from "../helpers/forced-deletion.mjs";

/** An effect about to be made on an actor takes the form of its name for the actor's gender (whoever adds it: an action, a table, the sheet, a drop). */
function onPreCreate(effect, data) {
  const parent = effect.parent;
  if (parent?.documentName !== "Actor") return;
  const update = nameFormUpdate({ name: data.name ?? effect.name, flags: data.flags ?? effect._source?.flags }, parent.system?.gender);
  if (update) effect.updateSource(withDeletions(update));
}

/** The gender of an actor changed (by this user): its effects with two forms take the new one. */
async function onActorUpdated(actor, changes, options, userId) {
  if (userId !== game.user.id || changes.system?.gender === undefined) return;
  const updates = actor.effects.map(effect => ({ id: effect.id, update: nameFormUpdate(effect._source, actor.system.gender) })).filter(entry => entry.update);
  if (updates.length) await actor.updateEmbeddedDocuments("ActiveEffect", updates.map(({ id, update }) => ({ _id: id, ...withDeletions(update) })));
}

/** Register the hooks (called when the module loads). */
export function registerEffectForms() {
  Hooks.on("preCreateActiveEffect", onPreCreate);
  Hooks.on("updateActor", (...args) => { onActorUpdated(...args).catch(error => console.error("Scarmark | renaming the effects of an actor for its gender failed", error)); });
}
