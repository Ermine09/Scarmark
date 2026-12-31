/** Destroying a gear item: the trash icon, or a button of the Parts tab. The ways to destroy it are "Destroy" (the plain one) and the types of its parts and of its "when destroyed" actions; the actions of the way run, the parts of the way go onto the character (into the same container), and one of the item is gone. */
import { ACTION_TRIGGER_DESTROYED } from "../config/index.mjs";
import { actionsFor, destroyWaysOf, partsOfType, partItemData, isMeasuredItem, stackSignature, mergedLump, afterTaking, roundAmount } from "../rules/index.mjs";
import { runActions } from "./actions/run.mjs";
import { withUndo } from "./undo-delete.mjs";
import { pickButton } from "./alterations.mjs";
import { speak, cardHtml, cardLine, cardBlock, cardList, cardText, actorName } from "./chat.mjs";
import { esc } from "./escape.mjs";
import { localizer } from "./i18n.mjs";

const T = localizer("SCARMARK.Parts");

/** The label of a way of destroying as the menu and the buttons show it: its name, or "Destroy" for the plain way with none. */
export const destroyLabel = (way) => way.label || T("destroy");

/** The parts of the way go onto the character as new items, in the container of the destroyed item. Returns their names and the ids of the new items. */
async function giveParts(actor, item, type) {
  const chosen = partsOfType(item.system.parts, type);
  if (!chosen.length) return { names: [], ids: [] };
  const place = { container: item.system.container ?? "", carried: item.system.carried !== false };
  const data = chosen.map(part => partItemData(part, item.system.partData?.[part.id], place));
  // A measured part joins a lump of the same kind the character already holds (the amounts add up), so there is one lump of wax and not many that cannot merge; the rest become new items.
  const merged = [];
  const fresh = [];
  for (const entry of data) {
    const same = isMeasuredItem(entry.system.tags) ? actor.items.find(held => (held.system.container ?? "") === entry.system.container && held.name === entry.name && stackSignature(held.toObject()) === stackSignature(entry)) : null;
    if (!same) { fresh.push(entry); continue; }
    const lump = mergedLump([same.system, entry.system]);
    await same.update({ "system.quantity": 1, "system.weight": lump.weight, "system.value": lump.value });
    merged.push({ id: same.id, amount: entry.system.weight, value: entry.system.value });
  }
  const made = fresh.length ? await actor.createEmbeddedDocuments("Item", fresh) : [];
  const shown = (part) => (isMeasuredItem((item.system.partData?.[part.id]?.system ?? {}).tags) ? `${part.name} (${roundAmount(part.quantity)} kg)` : part.quantity > 1 ? `${part.name} (${part.quantity})` : part.name);
  return { names: chosen.map(shown), ids: made.map(document => document.id), merged };
}

/** The undo of a destroyed item that gave parts: it is refused unless every part is still on the character, and then they go. */
const partsUndo = (ids, merged = []) => ({
  check: (actor) => { if (ids.some(id => !actor.items.has(id)) || merged.some(add => !actor.items.has(add.id) || actor.items.get(add.id).system.weight * actor.items.get(add.id).system.quantity < add.amount - 0.0005)) throw new Error(T("partsGone")); },
  after: async (actor) => {
    await actor.deleteEmbeddedDocuments("Item", ids);
    // what joined a lump comes out of it again
    for (const add of merged) {
      const held = actor.items.get(add.id);
      const left = held ? afterTaking(held.system, add.amount) : null;
      if (left) await held.update({ "system.quantity": 1, "system.weight": left.weight, "system.value": left.value });
      else if (held) await actor.deleteEmbeddedDocuments("Item", [held.id]);
    }
  }
});

/** One of the item is gone: the whole item when it is the last, else the stack is one less. The Undo gives it back, and takes the parts that came out of it away again (only while they are all still there). */
async function removeOne(actor, item, partIds, merged = []) {
  const quantity = item.system.quantity ?? 1;
  const operation = quantity > 1 ? () => item.update({ "system.quantity": quantity - 1 }) : () => actor.deleteEmbeddedDocuments("Item", [item.id]);
  return withUndo(actor, [item.toObject()], operation, { restoreFields: quantity > 1 ? ["system.quantity"] : [], extra: partIds.length || merged.length ? partsUndo(partIds, merged) : undefined });
}

/**
 * Destroy an item of a character one way: the actions of that way run (when it has any), its parts are given, one of the item is removed.
 *
 * @param {Actor} actor
 * @param {Item} item a gear item of the actor
 * @param {string} [type] the way ("" is the plain one)
 */
export async function destroyItem(actor, item, type = "") {
  const ran = actionsFor(item.system.actions, ACTION_TRIGGER_DESTROYED, type).length > 0;
  if (ran) await runActions(item, ACTION_TRIGGER_DESTROYED, { set: type, actor });
  const { names, ids, merged } = await giveParts(actor, item, type);
  // The chat says what became of the item: it "is now <the text of the way>" (zničen for the plain way), and what it leaves behind.
  if (ran || names.length) {
    // one card: who destroys what (the name of the character in ochre), and the parts it leaves as a list
    const sentence = cardText("SCARMARK.Parts.done", { actor: actorName(actor.name), item: item.name, way: type || T("destroyed") });
    const left = names.length ? cardBlock(T("leaves"), cardList(names.map(esc))) : "";
    await speak(actor, cardHtml({ body: cardLine(sentence) + left }));
  }
  await removeOne(actor, item, ids, merged);
}

/** The trash icon of a gear row: with only the plain way the item is destroyed at once; with more, the user picks the way. */
export async function trashGear(actor, item) {
  const ways = destroyWaysOf({ parts: item.system.parts, actions: item.system.actions });
  // Only the plain way: it is done at once, its actions run and its parts are given; with more ways the user picks one.
  if (ways.length === 1) return destroyItem(actor, item, "");
  const type = await pickButton({ title: item.name, choices: ways.map(way => ({ value: way.type, label: destroyLabel(way) })) });
  if (type !== null) return destroyItem(actor, item, type);
}
