/** Forms: one character with several sheets (a vampire and its human form). A change of form moves what the form carries (config/forms.mjs FORM_AREAS) from the sheet that holds the character to the other, and moves it back on the next change. Nothing is ever deleted before it has arrived: a piece is created on the other sheet (with its own id, so a container keeps its contents), checked there, and only then removed from the first. A change that was interrupted is finished by the next one (`formPending`). */
import { queueCarriedSync } from "./actions/effects.mjs";
import { deleteEmbeddedIfThere } from "./embedded.mjs";
import { SYSTEM_ID, QUERIES, flagPath } from "../constants.mjs";
import { FORM_FLAGS, FORM_ACTOR_TYPES, FORM_TOKEN_FIELDS, FORM_FOLDER } from "../config/index.mjs";
import { pathsOf, validCarry, itemsToMove, itemsToClaim, effectsToMove, effectsToClaim, changeSteps, formNameOk, tokenPicture } from "../rules/index.mjs";
import { gmDoes } from "./gm-relay.mjs";
import { warn } from "./notify.mjs";
import { forcedDeletion } from "./forced-deletion.mjs";
import { ensureFolder, findFolder } from "./folders.mjs";
import { compareNames } from "./packs.mjs";

/** The options of every write of a change. Foundry writes into the options it is given (the parent of the document, the updates), so every call gets its own copy (`options()`), never a shared object. */
const options = () => ({ scarmarkForm: true, animate: false });
const flag = (document, key) => document.getFlag?.(SYSTEM_ID, FORM_FLAGS[key]);
const homeOf = (document) => flag(document, "home") ?? null;
const itemRecord = (item) => ({ id: item.id, type: item.type, natural: Boolean(item.system?.natural), home: homeOf(item) });
const effectRecord = (effect) => ({ id: effect.id, home: homeOf(effect) });
const sourceOf = (actor, path) => foundry.utils.deepClone(foundry.utils.getProperty(actor._source, `system.${path}`));

/** The forms of an original: [{ actorId, carry }]. A form whose sheet was deleted is no form any more. */
export const formsOf = (original) => (flag(original, "forms")?.forms ?? []).filter(entry => game.actors.get(entry.actorId));

/** Every sheet of the character: the original, then its forms. */
export const sheetsOf = (original) => [original, ...formsOf(original).map(entry => game.actors.get(entry.actorId))];

/** The id of the actor that holds the character now (the original unless a form does; a deleted form holds nobody). */
export const activeIdOf = (original) => {
  const active = flag(original, "forms")?.active;
  return active && game.actors.get(active) ? active : original.id;
};

/** Update data that makes the object at system.<path> of `target` equal to `value`: its keys are written and the keys it has that `value` lacks are deleted (Foundry 14 has no "==" replace; deleting by hand is what it asks for). */
function replacing(target, path, value) {
  const wanted = value ?? {};
  const update = Object.fromEntries(Object.entries(wanted).map(([key, entry]) => [`system.${path}.${key}`, entry]));
  for (const key of Object.keys(sourceOf(target, path) ?? {})) if (!(key in wanted)) update[`system.${path}.${key}`] = forcedDeletion();
  return update;
}

/** Mark the pieces a sheet already owns as its own, so they stay when the character leaves it. */
async function claim(actor, carry) {
  const mark = (id) => ({ _id: id, [flagPath(FORM_FLAGS.home)]: actor.id });
  const items = itemsToClaim(actor.items.map(itemRecord), carry);
  if (items.length) await actor.updateEmbeddedDocuments("Item", items.map(mark), options());
  const effects = effectsToClaim(actor.effects.map(effectRecord), carry);
  if (effects.length) await actor.updateEmbeddedDocuments("ActiveEffect", effects.map(mark), options());
}

/** Move documents from one actor to another: create them on the target (the id stays, a piece that is already there is not made twice), check they are all there, then remove them from the source. */
async function moveDocuments(source, target, name, ids) {
  const collection = name === "Item" ? "items" : "effects";
  const documents = ids.map(id => source[collection].get(id)).filter(Boolean);
  const missing = documents.filter(document => !target[collection].has(document.id));
  if (missing.length) await target.createEmbeddedDocuments(name, missing.map(document => document.toObject()), { ...options(), keepId: true });
  if (documents.some(document => !target[collection].has(document.id))) throw new Error(`Scarmark | a change of form could not move everything (${name}); nothing was removed from ${source.name}`);
  // Other workflows (the sync of carried effects after the items left) may be removing the same pieces: leave out what is already gone.
  if (documents.length) await deleteEmbeddedIfThere(source, name, documents.map(document => document.id), options());
}

/** Copy the borrowed fields (the attributes and the like the carry list names) from the sheet the character leaves onto the one it goes to. What a form owned of them is kept (its stash) until the character leaves it again. */
async function copyFields(from, to, form, carry, arriving) {
  const paths = pathsOf(carry);
  if (!paths.length) return;
  if (arriving) {
    const own = flag(form, "stash") ?? Object.fromEntries(paths.map(path => [path, sourceOf(form, path)]));
    const update = Object.assign({}, ...paths.map(path => replacing(form, path, sourceOf(from, path))));
    await form.update({ ...update, [flagPath(FORM_FLAGS.stash)]: own }, options());
  } else {
    await to.update(Object.assign({}, ...paths.map(path => replacing(to, path, sourceOf(from, path)))), options());
  }
}

/** The character now lives on `to`: that is written first (and the marker of the step goes), so an interruption after it can only leave the borrowed fields on the form (kept for its next departure), never lose them; then the fields the form borrowed go back to it, because until now they were still the current ones. */
async function finishStep(original, from, to, arriving) {
  const forms = flag(original, "forms") ?? { forms: [], active: null };
  await original.update({ [flagPath(FORM_FLAGS.forms)]: { ...forms, active: to.id === original.id ? null : to.id }, [flagPath(FORM_FLAGS.pending)]: forcedDeletion() }, options());
  const stash = !arriving && flag(from, "stash");
  if (stash) await from.update({ ...Object.assign({}, ...Object.entries(stash).map(([path, value]) => replacing(from, path, value))), [flagPath(FORM_FLAGS.stash)]: forcedDeletion() }, options());
}

/** One step: the character goes from one sheet to the other. `step` is { from, to, form } of changeSteps; `resumed` says the marking of the sheet it arrives on was done before the step was interrupted. */
async function runStep(original, step, resumed) {
  const [from, to, form] = [step.from, step.to, step.form].map(id => game.actors.get(id));
  if (!from || !to || !form) throw new Error("Scarmark | a change of form needs both sheets");
  const carry = validCarry(flag(form, "forms")?.carry);
  const arriving = to.id === form.id;
  const pending = (claimed) => original.setFlag(SYSTEM_ID, FORM_FLAGS.pending, { ...step, claimed });
  await pending(Boolean(resumed));
  if (arriving && !resumed) await claim(to, carry);
  await pending(true);
  await copyFields(from, to, form, carry, arriving);
  await moveDocuments(from, to, "Item", itemsToMove(from.items.map(itemRecord), carry, from.id));
  await moveDocuments(from, to, "ActiveEffect", effectsToMove(from.effects.map(effectRecord), carry, from.id));
  await finishStep(original, from, to, arriving);
}

/** Put the tokens of the other sheets of the character on the sheet it arrived on (`fromIds`: the ids of those sheets): the actor and the look of its prototype token (name, picture, size, light). Combatants follow. A token that is already on the right sheet is left alone, and one that was left on the wrong sheet by an earlier interrupted change is put right. */
async function swapTokens(fromIds, to, original) {
  if (!to || !fromIds.length) return;
  const prototype = to.prototypeToken.toObject();
  const look = foundry.utils.deepClone(Object.fromEntries(FORM_TOKEN_FIELDS.filter(key => key in prototype).map(key => [key, prototype[key]])));
  // A sheet whose token never got a picture shows the portrait of the sheet; with neither, the token keeps the picture it has (an empty path is not a picture).
  const src = tokenPicture({ prototype: prototype.texture?.src, portrait: to.img, original: to.id === original.id ? null : original.prototypeToken.toObject().texture?.src });
  if (src) look.texture = { ...look.texture, src };
  else delete look.texture;
  try {
    for (const scene of game.scenes) {
      const updates = scene.tokens.filter(token => fromIds.includes(token.actorId)).map(token => ({ _id: token.id, actorId: to.id, actorLink: prototype.actorLink, ...look }));
      if (updates.length) await scene.updateEmbeddedDocuments("Token", updates, options());
    }
    for (const combat of game.combats) {
      const updates = combat.combatants.filter(combatant => fromIds.includes(combatant.actorId)).map(combatant => ({ _id: combatant.id, actorId: to.id }));
      if (updates.length) await combat.updateEmbeddedDocuments("Combatant", updates, options());
    }
  } catch (error) {
    console.warn("Scarmark | the tokens could not follow a change of form", error);
    warn("SCARMARK.Forms.tokenFailed");
  }
}

/** The GM side: the character of this original goes to the sheet `toId` (a form or the original). A change that was interrupted is finished first. Returns whether it was done. */
export async function applyFormChange({ originalId, toId }) {
  const original = game.actors.get(originalId);
  if (!original) return false;
  const pending = flag(original, "pending");
  if (pending) await runStep(original, pending, pending.claimed);
  const before = game.actors.get(activeIdOf(original));
  const steps = changeSteps(original.id, before?.id, toId);
  for (const step of steps) await runStep(original, step, false);
  // The tokens follow once everything has arrived: a token that cannot be changed leaves the pieces where they are. Every other sheet of the character counts, whatever the marker says: that puts a token right that an interrupted change left behind.
  const others = sheetsOf(original).filter(sheet => sheet && sheet.id !== toId).map(sheet => sheet.id);
  await swapTokens(others, game.actors.get(toId), original);
  // The carried effects of both sheets are put right once, now that everything has arrived (the hooks leave the pieces of a change alone).
  for (const actor of new Set([before, game.actors.get(toId)])) if (actor) await queueCarriedSync(actor);
  return true;
}

/** Change form: the GM does it, or is asked to. The sheet of whoever now holds the character opens where the sheet you pressed the button on was, and the sheets of the character that were open and no longer hold it close (Foundry closes them itself when the token is given to another actor, so they would only flicker). */
export async function changeForm(original, toId) {
  // A token that is not linked has a copy of the character of its own: what the change moves (the real actor's pieces) is not what that sheet shows.
  const held = activeIdOf(original);
  if (game.scenes.some(scene => scene.tokens.some(token => token.actorId === held && !token.actorLink))) {
    warn("SCARMARK.Forms.unlinked");
    return false;
  }
  const open = sheetsOf(original).filter(actor => actor?.sheet?.rendered);
  const position = open[0] ? { ...open[0].sheet.position } : null;
  const done = await gmDoes(applyFormChange, QUERIES.changeForm, { originalId: original.id, toId });
  if (!done) return done;
  const target = game.actors.get(toId);
  for (const actor of open) if (actor.id !== toId && actor.sheet.rendered) await actor.sheet.close();
  if (target) await target.sheet.render({ force: true, ...(position && !target.sheet.rendered ? { position } : {}) });
  return done;
}

/** The original of a sheet: the sheet itself, or the one it is a form of. */
export const originalOf = (actor) => game.actors?.get(flag(actor, "forms")?.origin) ?? actor;

/** What the header of a sheet shows: the sheets of the character (the one that holds it is marked, the others can be changed into) and whether a form can be added; null when there is nothing to show. */
export function formsContextOf(actor) {
  if (!FORM_ACTOR_TYPES.includes(actor.type)) return null;
  const original = originalOf(actor);
  const activeId = activeIdOf(original);
  const sheets = sheetsOf(original).filter(Boolean);
  const visible = sheets.filter(sheet => game.user?.isGM || sheet.isOwner);
  // The sheet the character is in is not offered: it is already what the character is.
  const targets = visible.length > 1 ? visible.filter(sheet => sheet.id !== activeId).map(sheet => ({ id: sheet.id, name: sheet.name, active: false, removable: game.user?.isGM && sheet.id !== original.id })) : [];
  const canAdd = game.user?.isGM && original.id === actor.id;
  return targets.length || canAdd ? { targets, canAdd } : null;
}

/** The existing sheets that can become a form of an original: the ones of its type in the folder of the forms (or a folder inside it) that are not an original or a form already. Empty when there is no such folder. */
export function formCandidates(original) {
  const root = findFolder("Actor", FORM_FOLDER, { topLevel: true });
  if (!root) return [];
  const inRoot = (actor) => {
    for (let folder = actor.folder; folder; folder = folder.folder) if (folder.id === root.id) return true;
    return false;
  };
  return game.actors.filter(actor => actor.id !== original.id && actor.type === original.type && !alreadyLinked(actor) && inRoot(actor)).sort(compareNames);
}

const alreadyLinked = (actor) => Boolean(flag(actor, "forms"));

/** Make a sheet a form of an original (GM): a new sheet of the same type, or an existing one (`sourceId`). The carry list is fixed from now on; to change it, remove the form and add it again. Returns the form, or null when it cannot be one. */
export async function addForm(original, { sourceId = "", name = "", carry = [] }) {
  // A sheet opened on an unlinked token is a copy of the character that belongs to that token: the link would be written on the copy and lost with it.
  if (original.isToken) {
    warn("SCARMARK.Forms.unlinked");
    return null;
  }
  const existing = sourceId ? game.actors.get(sourceId) : null;
  if (alreadyLinked(original) && flag(original, "forms").origin) return null;
  if (existing && (existing.id === original.id || existing.type !== original.type || alreadyLinked(existing))) {
    warn("SCARMARK.Forms.notAForm");
    return null;
  }
  const list = validCarry(carry);
  const sheetName = (existing?.name ?? name).trim();
  if (!formNameOk(sheetName, original.name)) {
    warn("SCARMARK.Forms.nameTaken", { original: original.name });
    return null;
  }
  const folder = await ensureFolder("Actor", FORM_FOLDER, { topLevel: true });
  const form = existing ?? await Actor.create({ name: sheetName, type: original.type, folder: folder.id, ownership: original.toObject().ownership, prototypeToken: { name: sheetName, actorLink: true } });
  if (existing) await existing.update({ folder: folder.id }, {});
  await form.setFlag(SYSTEM_ID, FORM_FLAGS.forms, { origin: original.id, carry: list });
  const link = flag(original, "forms") ?? { forms: [], active: null };
  await original.setFlag(SYSTEM_ID, FORM_FLAGS.forms, { ...link, forms: [...link.forms, { actorId: form.id, carry: list }] });
  return form;
}

/** Take a sheet out of the forms of its original (GM): it stays as an ordinary sheet with everything on it. Not while the character is in it. Returns whether it was done. */
export async function removeForm(original, formId) {
  const link = flag(original, "forms");
  if (!link?.forms.some(entry => entry.actorId === formId)) return false;
  if (activeIdOf(original) === formId) {
    warn("SCARMARK.Forms.removeActive");
    return false;
  }
  const form = game.actors.get(formId);
  await original.setFlag(SYSTEM_ID, FORM_FLAGS.forms, { ...link, forms: link.forms.filter(entry => entry.actorId !== formId) });
  if (form) {
    await form.unsetFlag(SYSTEM_ID, FORM_FLAGS.forms);
    await form.unsetFlag(SYSTEM_ID, FORM_FLAGS.stash);
    form.sheet?.rendered && form.sheet.render();
  }
  return true;
}

/** Register the GM query of the forms (called when the module loads). */
export function registerForms() {
  Hooks.once("init", () => { CONFIG.queries[QUERIES.changeForm] = applyFormChange; });
  // The sheet that holds the character cannot be deleted: its tokens and everything it carries would go with it.
  Hooks.on("preDeleteActor", (actor) => {
    const original = originalOf(actor);
    if (original.id === actor.id || activeIdOf(original) !== actor.id) return true;
    warn("SCARMARK.Forms.deleteActive");
    return false;
  });
  // The header of every sheet of the character shows who holds it: draw them all again when the link changes.
  Hooks.on("updateActor", (actor, changes) => {
    if (!Object.keys(changes.flags?.[SYSTEM_ID] ?? {}).some(key => key.replace("-=", "") === FORM_FLAGS.forms)) return;
    const original = originalOf(actor);
    for (const sheet of sheetsOf(original)) if (sheet?.sheet?.rendered) sheet.sheet.render();
  });
}
