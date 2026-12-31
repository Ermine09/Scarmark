/** Saving an action or an effect of a document to a compendium: the dialog that asks where, and the copy. Only world compendiums are offered (a system one is locked); when the usual one does not exist in the world yet, the dialog offers to make it. */
import { SYSTEM_ID, FLAGS, PACKS, EFFECT_PACKS } from "../constants.mjs";
import { ACTION_ENTRY_TYPE, REGION_ITEM_TYPE, EFFECT_TARGET_CHARACTER, EFFECT_TYPE_OF_ITEM } from "../config/index.mjs";
import { isEffectAction, nameKey, regionConfigOf, regionSystemOf, effectFlags } from "../rules/index.mjs";
import { effectPacks, libraryEffectsNamed } from "./effect-names.mjs";

import { esc } from "./escape.mjs";
import { collator } from "./i18n.mjs";
import { fieldValue } from "./form-fields.mjs";
import { warn, fail } from "./notify.mjs";
import { isCompendiumUuid, isWorldPack, shortName, writeUnlocked } from "./packs.mjs";
import { reportFor, applyReport } from "./library-sync.mjs";
import { itemCopyData } from "./item-library.mjs";

/** The value of the "make the usual compendium" option of the dialog. */
const NEW_PACK = "__new__";

/** The kind of an effect: the one it says, else the kind of the item it sits on (when it does not pass to the owner), else the character. */
const effectKindOf = (effect) => effectFlags(effect)[FLAGS.effectType]
  ?? (effect.parent?.documentName === "Item" && !effect.transfer ? EFFECT_TYPE_OF_ITEM[effect.parent.type] : null)
  ?? EFFECT_TARGET_CHARACTER;

/** The compendium an effect is offered first: the system compendium of its kind (constants.mjs EFFECT_PACKS: character-effects, weapon-effects, armor-effects; gear and wound effects go to character-effects). */
export const defaultEffectPack = (effect) => EFFECT_PACKS[effectKindOf(effect)] ?? EFFECT_PACKS.character;

/** Ask where to save with a roll-down of options ({ value, label, selected }): the value picked, or null when the dialog was closed. */
async function promptForPack(name, options) {
  const answer = await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.format("SCARMARK.Compendium.title", { name }) },
    content: `<div class="form-group"><label>${esc(game.i18n.localize("SCARMARK.Compendium.where"))}</label><select name="pack">${options.map(option => `<option value="${esc(option.value)}"${option.selected ? " selected" : ""}>${esc(option.label)}</option>`).join("")}</select></div>`,
    ok: { label: game.i18n.localize("SCARMARK.Compendium.save"), callback: (event, button) => ({ pack: fieldValue(button.form, "pack") }) },
    rejectClose: false
  });
  return answer ? answer.pack : null;
}

/**
 * Ask where to save. Returns the compendium (made first when the user took the "new" option), or null when the dialog was closed.
 *
 * @param {object} options
 * @param {string} options.documentName "Item" or "ActiveEffect": only compendiums of this kind
 * @param {string} options.defaultName the short name of the compendium offered first ("actions", "effects" ...)
 * @param {string} options.name the name of what is saved, for the title
 * @param {string} [options.label] the label of the compendium when it is made (the short name when missing, or the label of the system one)
 */
async function askPack({ documentName, defaultName, name, label: madeLabel }) {
  const packs = game.packs.filter(pack => pack.documentName === documentName && isWorldPack(pack) && !pack.locked);
  const label = madeLabel ?? game.packs.get(`${SYSTEM_ID}.${defaultName}`)?.metadata.label ?? defaultName;
  const options = packs.map(pack => ({ value: pack.collection, label: pack.metadata.label, selected: shortName(pack.collection) === defaultName }));
  // The usual compendium is not in the world yet: offer to make it, and take it unless the user picks another.
  if (!game.packs.get(`world.${defaultName}`)) options.unshift({ value: NEW_PACK, label: game.i18n.format("SCARMARK.Compendium.newPack", { label }), selected: true });
  if (!options.length) {
    warn("SCARMARK.Compendium.noPack");
    return null;
  }
  const picked = await promptForPack(name, options);
  if (picked === null) return null;
  if (picked !== NEW_PACK) return game.packs.get(picked) ?? null;
  return foundry.documents.collections.CompendiumCollection.createCompendium({ type: documentName, label, name: defaultName });
}

/** The value of the "a new compendium" option of the effect dialog. */
const NEW_EFFECT_PACK = "__newEffects__";

/** Ask for the label of a new effect compendium and make it (a world compendium; its short name comes from the label). Refused when a compendium of that label or name exists already. Returns it, or null. */
async function newEffectPack() {
  const answer = await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize("SCARMARK.Compendium.newPackTitle") },
    content: `<div class="form-group"><label>${esc(game.i18n.localize("SCARMARK.Compendium.newPackLabel"))}</label><input type="text" name="label" autofocus /></div>`,
    ok: { label: game.i18n.localize("SCARMARK.Compendium.newPackOk"), callback: (event, button) => ({ label: String(fieldValue(button.form, "label") ?? "").trim() }) },
    rejectClose: false
  });
  const label = answer?.label;
  if (!label) return null;
  const name = label.slugify({ strict: true });
  if (!name || game.packs.some(pack => nameKey(pack.metadata.label) === nameKey(label) || shortName(pack.collection) === name)) {
    warn("SCARMARK.Compendium.packTaken", { label });
    return null;
  }
  return foundry.documents.collections.CompendiumCollection.createCompendium({ type: "ActiveEffect", label, name });
}

/** Ask which effect compendium an effect is saved to: every effect compendium of the system and of the world (a locked one is unlocked for the write), the system one of its kind first, or a new one. Returns the compendium, or null. */
async function askEffectPack(effect) {
  const first = defaultEffectPack(effect);
  const packs = effectPacks().sort((a, b) => (b.collection === first) - (a.collection === first) || collator().compare(a.metadata.label, b.metadata.label));
  const options = [...packs.map(pack => ({ value: pack.collection, label: pack.metadata.label, selected: pack.collection === first })), { value: NEW_EFFECT_PACK, label: game.i18n.localize("SCARMARK.Compendium.newPackOption"), selected: !packs.length }];
  const picked = await promptForPack(effect.name, options);
  if (picked === null) return null;
  return picked === NEW_EFFECT_PACK ? newEffectPack() : game.packs.get(picked) ?? null;
}

/** Tell the user what was saved, where. */
const saved = (name, pack) => ui.notifications.info(game.i18n.format("SCARMARK.Compendium.saved", { name, pack: pack.metadata.label }));

/** The entry of `pack` with this name (matching ignores case and spacing, the same as a relink by name), or null. */
async function findByName(pack, name) {
  const index = await pack.getIndex({ fields: ["name"] });
  const found = index.find(entry => nameKey(entry.name) === nameKey(name));
  return found ? pack.getDocument(found._id) : null;
}

/**
 * Ask whether to overwrite the entry a save would otherwise duplicate, save as a new, separate entry anyway, or cancel. A library effect has no "save as a new one" (`allowNew` false): its name is unique across every effect compendium.
 *
 * @returns {Promise<"overwrite"|"new"|null>} null when cancelled, including the dialog closed
 */
async function askOverwrite(name, pack, { allowNew = true } = {}) {
  const values = { name, pack: pack.metadata.label };
  const body = allowNew ? game.i18n.format("SCARMARK.Compendium.clashBody", values) : game.i18n.format("SCARMARK.Compendium.clashUnique", values);
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.format("SCARMARK.Compendium.clashTitle", { name }) },
    content: `<p>${esc(body)}</p>`,
    buttons: [
      { action: "overwrite", label: game.i18n.localize("SCARMARK.Compendium.clashOverwrite"), default: true },
      ...(allowNew ? [{ action: "new", label: game.i18n.localize("SCARMARK.Compendium.clashNew") }] : []),
      { action: "cancel", label: game.i18n.localize("SCARMARK.Compendium.clashCancel") }
    ],
    rejectClose: false
  });
  return choice === "overwrite" || choice === "new" ? choice : null;
}

/** Save into `pack` under `name`: when an entry of that name exists, ask whether to overwrite it (`overwrite(existing)`) or go on to make a new one (`create()`); null when cancelled or when it failed (the user is told). `what` names the thing for the error ("an action"). */
async function saveOrOverwrite(pack, name, what, { overwrite, create }) {
  const existing = await findByName(pack, name);
  if (existing) {
    const choice = await askOverwrite(name, pack);
    if (!choice) return null;
    if (choice === "overwrite") {
      try {
        return await overwrite(existing);
      } catch (error) {
        fail(`overwriting ${what} in a compendium`, "SCARMARK.Compendium.failed", error);
        return null;
      }
    }
    // choice === "new": save as a new, separate entry, same as when there was no clash.
  }
  try {
    return await create();
  } catch (error) {
    fail(`saving ${what} to a compendium`, "SCARMARK.Compendium.failed", error);
    return null;
  }
}

/** Make every existing copy of `entry` identical to it again, without asking what to do (the GM already chose to overwrite a moment ago): the same report as syncChildrenOf, applied at once. */
async function syncSilently(entry) {
  const report = await reportFor(entry.uuid);
  if (!report.entries.length) return null;
  const done = await applyReport(report, { update: true });
  // A copy that could not be changed is told, not only logged: it stays different from the entry.
  if (done.failed.length) warn("SCARMARK.Sync.failed", { where: done.failed.join(", ") });
  return done;
}

/**
 * Save one action of a document as an entry of an action compendium (an Action item whose one action is a copy of it, with a fresh id, switched on). An action that names the document's own copy of a library effect is pointed back at the library effect, so the entry works on another item; one that names an effect that only lives on this document cannot travel, and the user is told.
 *
 * @param {foundry.abstract.Document} document the item, actor or region behavior that holds the action
 * @param {object} action the stored action
 * @returns {Promise<Item|null>} the entry made, or null when nothing was saved
 */
export async function saveActionToCompendium(document, action) {
  const name = action.name || game.i18n.localize("SCARMARK.Action.unnamed");
  const pack = await askPack({ documentName: "Item", defaultName: shortName(PACKS.actions), name });
  if (!pack) return null;
  const copy = { ...foundry.utils.deepClone(action), id: foundry.utils.randomID(), disabled: false, source: "", sourceId: "" };
  let travels = true;
  if (isEffectAction(action) && action.effect && !isCompendiumUuid(action.effect)) {
    const source = document.effects?.get(action.effect)?.getFlag(FLAGS.scope, FLAGS.librarySource);
    if (source) copy.effect = source;
    else travels = false;
  }

  return saveOrOverwrite(pack, name, "an action", {
    overwrite: async existing => {
      // The entry's own action keeps its id: every copy of it remembers that id (sourceId), and losing it would make them all unlinked.
      const ownId = existing._source.system.actions[0]?.id ?? copy.id;
      await existing.update({ "system.actions": [{ ...copy, id: ownId }] });
      if (!travels) warn("SCARMARK.Compendium.ownEffect", { name });
      const synced = await syncSilently(existing);
      ui.notifications.info(game.i18n.format("SCARMARK.Compendium.overwritten", { name, pack: pack.metadata.label, copies: synced?.actions ?? 0 }));
      return existing;
    },
    create: async () => {
      const entry = await Item.implementation.create({ name, type: ACTION_ENTRY_TYPE, system: { actions: [copy] } }, { pack: pack.collection });
      saved(name, pack);
      if (!travels) warn("SCARMARK.Compendium.ownEffect", { name });
      return entry;
    }
  });
}

/**
 * Save an Active Effect as an entry of an effect compendium (a plain copy: where it came from and the mark of an action that owns it are left out). A name is unique across every effect compendium: when a library effect of this name exists (in whichever compendium, the one it came from included), the only choice is to overwrite that one, and its copies in the world are then made the same (sync by name). A new entry goes to the compendium picked.
 *
 * @param {ActiveEffect} effect
 * @returns {Promise<ActiveEffect|null>} the entry made or overwritten, or null when nothing was saved
 */
export async function saveEffectToCompendium(effect) {
  if (!effect) return null;
  const data = effect.toObject();
  delete data._id;
  delete data.origin;
  delete data.start;
  const flags = data.flags?.[FLAGS.scope];
  if (flags) {
    delete flags[FLAGS.librarySource];
    delete flags[FLAGS.ownedByAction];
    delete flags[FLAGS.expireWorldTime];
  }
  const taken = libraryEffectsNamed(effect.name)[0];
  try {
    if (taken) {
      if ((await askOverwrite(effect.name, taken.pack, { allowNew: false })) !== "overwrite") return null;
      const existing = await fromUuid(taken.uuid);
      if (!existing) return null;
      await writeUnlocked(taken.pack, () => existing.update(data));
      const synced = await syncSilently(existing);
      ui.notifications.info(game.i18n.format("SCARMARK.Compendium.overwritten", { name: effect.name, pack: taken.pack.metadata.label, copies: synced?.effects ?? 0 }));
      return existing;
    }
    const pack = await askEffectPack(effect);
    if (!pack) return null;
    const entry = await writeUnlocked(pack, () => ActiveEffect.implementation.create(data, { pack: pack.collection }));
    if (entry) saved(effect.name, pack);
    return entry ?? null;
  } catch (error) {
    fail("saving an effect to a compendium", "SCARMARK.Compendium.failed", error);
    return null;
  }
}

/**
 * Save a region (all its shapes, its behaviors and its look, not where it is) as an item of the regions compendium: a region item (data/item-region.mjs). The compendium is a world one, made the first time. A region with the same name asks whether to overwrite it; a working copy made to edit a saved region goes back into that one, without asking, and is removed.
 *
 * @param {Region} region the region, as it is on the scene
 * @returns {Promise<Item|null>} the item made or changed, or null when nothing was saved
 */
export async function saveRegionToCompendium(region) {
  if (!region) return null;
  const system = regionSystemOf(regionConfigOf(region.toObject(), region.parent?.grid?.size));
  const editing = region.getFlag(FLAGS.scope, FLAGS.editing);
  const own = editing ? await fromUuid(editing) : null;
  if (own) {
    try {
      await own.update({ system });
      await region.delete();
      ui.notifications.info(game.i18n.format("SCARMARK.Region.updated", { name: own.name }));
      return own;
    } catch (error) {
      fail("saving an edited region to a compendium", "SCARMARK.Compendium.failed", error);
      return null;
    }
  }
  const name = region.name || game.i18n.localize("SCARMARK.Region.unnamed");
  const pack = await askPack({ documentName: "Item", defaultName: shortName(PACKS.regions), name, label: game.i18n.localize("SCARMARK.Region.packLabel") });
  if (!pack) return null;

  return saveOrOverwrite(pack, name, "a region", {
    overwrite: async existing => {
      await existing.update({ system });
      saved(name, pack);
      return existing;
    },
    create: async () => {
      const entry = await Item.implementation.create({ name, type: REGION_ITEM_TYPE, system }, { pack: pack.collection });
      saved(name, pack);
      return entry;
    }
  });
}

/** The system compendium an item of each type is offered first (the world compendium of the same short name is the one it is saved to). */
const ITEM_PACKS = { gear: "gear", potion: "gear", container: "bags", weapon: "weapons", missile: "weapons", armor: "armor", trait: "racial-traits", skill: "skills", invocation: "invocations" };

/**
 * Save an item as an entry of an item compendium: a plain copy (it keeps its data, effects and actions; where it sat, in which container or on which character, is left out). An entry of the same name is overwritten when the user says so. Only a GM can write to a compendium.
 *
 * @param {Item} item an item of a character, of the world or of a compendium
 * @returns {Promise<Item|null>} the entry made or changed, or null when nothing was saved
 */
export async function saveItemToCompendium(item) {
  if (!item) return null;
  const data = itemCopyData(item);
  const pack = await askPack({ documentName: "Item", defaultName: item.system?.isTrap ? "traps" : ITEM_PACKS[item.type] ?? "gear", name: item.name });
  if (!pack) return null;
  return saveOrOverwrite(pack, item.name, "an item", {
    overwrite: async existing => {
      await writeUnlocked(pack, async () => {
        await existing.update({ name: data.name, img: data.img, system: data.system, flags: data.flags });
        // The effects are the item's too: the entry gets exactly the ones the item has now.
        const old = existing.effects.map(effect => effect.id);
        if (old.length) await existing.deleteEmbeddedDocuments("ActiveEffect", old);
        if (data.effects?.length) await existing.createEmbeddedDocuments("ActiveEffect", data.effects, { keepId: true });
      });
      saved(item.name, pack);
      return existing;
    },
    create: async () => {
      const entry = await writeUnlocked(pack, () => Item.implementation.create(data, { pack: pack.collection }));
      saved(item.name, pack);
      return entry;
    }
  });
}
