/**
 * Unique effects: an effect with its unique box ticked (FLAGS.unique) cannot be added when the same effect is already on the same item or actor (rules/effect-unique.mjs). The check runs on the client that adds the effect, before it is created.
 */
import { trapBase, uniqueConflict, supersededEffects, outrankingEffect } from "../rules/index.mjs";
import { warn } from "../helpers/notify.mjs";
import { esc } from "../helpers/escape.mjs";
import { speak, cardHtml, cardLine } from "../helpers/chat.mjs";
import { FLAGS } from "../constants.mjs";
import { TRAP_ACTOR_TYPE } from "../config/index.mjs";

/** An effect an item gives only by being owned or carried (a "carried" action, or an owned one that transfers): the character does not use the item, so a second copy is refused without a word, no warning and no chat line. */
const givenByOwning = (data) => Boolean(foundry.utils.getProperty(data, `flags.${FLAGS.scope}.${FLAGS.carriedBy}`) || foundry.utils.getProperty(data, `flags.${FLAGS.scope}.${FLAGS.ownedByAction}`));

/** Say in the chat that the effect did not take: "<character> used <item>. But <target> already has <effect>." The character and item come from the origin of the effect (the item whose action put it on); without one the line names only the target. */
function tellInChat(data, parent, conflict) {
  const origin = data.origin ? fromUuidSync(data.origin) : null;
  const item = origin?.documentName === "Item" ? origin : null;
  const character = item?.parent?.name ?? game.user.character?.name ?? game.user.name;
  const text = item
    ? game.i18n.format("SCARMARK.Effect.alreadyThereChat", { character, item: item.name, target: parent.name, effect: conflict.name })
    : game.i18n.format("SCARMARK.Effect.alreadyThere", { target: parent.name, effect: conflict.name });
  speak(game.user.character, cardHtml({ body: cardLine(esc(text)) }), { alias: game.user.name }).catch(error => console.warn("Scarmark | could not post the unique effect line", error));
}

/** Whether a document is a trap, or an item or container with one: its effects wait for the one caught, so they neither exclude nor replace each other there. */
const holdsTrap = (document) => document.type === TRAP_ACTOR_TYPE || (document.system?.isTrap === true && trapBase(document.documentName, document.type) !== null);

/** preCreateActiveEffect: refuse a second copy of a unique effect on the document that would hold it. Returns false to stop the creation. */
function refuseDuplicate(effect, data) {
  const parent = effect.parent;
  if (!parent?.effects || holdsTrap(parent)) return true;
  const objects = parent.effects.map(existing => existing.toObject());
  const candidate = { ...data, name: data.name ?? effect.name };
  const conflict = uniqueConflict(objects, candidate);
  if (!conflict) {
    // Only the strongest of a family counts: a weaker one than an effect already there does not take hold.
    const stronger = outrankingEffect(objects, candidate);
    if (stronger) {
      if (!givenByOwning(data)) warn("SCARMARK.Effect.outranked", { target: parent.name, effect: candidate.name, stronger: stronger.name });
      return false;
    }
    const weaker = supersededEffects(objects, candidate);
    if (weaker.length) {
      parent.deleteEmbeddedDocuments("ActiveEffect", weaker.map(item => item._id)).catch(error => console.warn("Scarmark | could not remove the weaker effect", error));
      ui.notifications.info(game.i18n.format("SCARMARK.Effect.supersedes", { target: parent.name, effect: candidate.name, weaker: weaker.map(item => item.name).join(", ") }));
    }
    return true;
  }
  if (givenByOwning(data)) return false;
  warn("SCARMARK.Effect.alreadyThere", { target: parent.name, effect: conflict.name });
  tellInChat(data, parent, conflict);
  return false;
}

/** createItem: a poison that comes as an item (an "Otrava" injury carries its effects) removes the weaker poison items the character already has, and goes again itself when the character has a stronger one: each item counts with the tags of its effects. */
export function replaceWeakerItems(item, options, userId) {
  const actor = item.parent;
  if (userId !== game.user.id || actor?.documentName !== "Actor" || holdsTrap(item)) return;
  const asEffect = (source) => ({ source, flags: { [FLAGS.scope]: { tags: [...new Set(Array.from(source.effects).flatMap(effect => effect.toObject().flags?.[FLAGS.scope]?.tags ?? []))] } } });
  const others = actor.items.filter(other => other.id !== item.id && other.effects.size && !holdsTrap(other)).map(asEffect);
  // A weaker poison than one the character already has does not take hold: the new item goes again.
  const stronger = outrankingEffect(others, asEffect(item));
  if (stronger) {
    item.delete().catch(error => console.warn("Scarmark | could not remove the weaker poison", error));
    ui.notifications.info(game.i18n.format("SCARMARK.Effect.outranked", { target: actor.name, effect: item.name, stronger: stronger.source.name }));
    return;
  }
  const weaker = supersededEffects(others, asEffect(item)).map(entry => entry.source);
  if (!weaker.length) return;
  actor.deleteEmbeddedDocuments("Item", weaker.map(other => other.id)).catch(error => console.warn("Scarmark | could not remove the weaker poison", error));
  ui.notifications.info(game.i18n.format("SCARMARK.Effect.supersedes", { target: actor.name, effect: item.name, weaker: weaker.map(other => other.name).join(", ") }));
}

/** Hook the check into effect creation (called when the module loads). */
export function registerEffectUnique() {
  Hooks.on("preCreateActiveEffect", refuseDuplicate);
  Hooks.on("createItem", replaceWeakerItems);
}
