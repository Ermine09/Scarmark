/** The Parts tab of a gear item: what it falls into when it is destroyed (name | way | quantity), and a button per way of destroying it. */
import { destroyWaysOf, TAG_VOCABULARY, generalTags, derivedTags } from "../rules/index.mjs";
import { destroyItem, destroyLabel } from "../helpers/destroy.mjs";
import { openAddMenu, openSearchMenu } from "./effect-menu.mjs";
import { listItemLibrary, librarySnapshot } from "../helpers/item-library.mjs";
import { warn } from "../helpers/notify.mjs";
import { unset } from "../helpers/forced-deletion.mjs";
import { localizer } from "../helpers/i18n.mjs";

const T = localizer("SCARMARK.Parts");

/** The options of the way roll-down of a part: the ways of the item, the part's own way too when it is not one of them. */
const waysFor = (part, ways) => {
  const own = String(part.type ?? "").trim();
  const all = ways.some(way => way.type === own) ? ways : [...ways, { type: own, label: own }];
  return all.map(way => ({ value: way.type, label: destroyLabel(way), selected: way.type === own }));
};

/** The context of the tab: the rows of the parts, the ways already named (for the suggestions), and the buttons (only on an item of a character the user owns). */
export function partsContext(item, editable) {
  const parts = item.system.parts ?? [];
  // The ways a part can be given by: the plain one and the ones the item's "when destroyed" actions make; a way a part keeps from before stays on offer, so it is not lost.
  const ways = destroyWaysOf({ parts: [], actions: item.system.actions });
  const onActor = item.parent?.documentName === "Actor" && item.parent.isOwner;
  return {
    partRows: parts.map((part, index) => ({ ...part, index, ways: waysFor(part, ways) })),
    destroyButtons: destroyWaysOf({ parts, actions: item.system.actions }).map(way => ({ type: way.type, label: destroyLabel(way), off: !onActor })),
    editableParts: editable,
    tagList: [...(item.system.tags ?? [])],
    derivedTagList: derivedTags(item.system.tags)
  };
}

/** Add a part: a blank one, or a copy of a compendium item (its data is kept with the part). */
async function onAddPart(event, target) {
  const add = async (uuid) => {
    const id = foundry.utils.randomID();
    const parts = foundry.utils.deepClone(this.document._source.system.parts ?? []);
    const update = {};
    if (uuid) {
      const data = await librarySnapshot(uuid);
      if (!data) return warn("SCARMARK.AddMenu.itemMissing");
      parts.push({ id, name: data.name, type: "", quantity: 1, source: uuid });
      update[`system.partData.${id}`] = data;
    } else {
      parts.push({ id, name: T("newPart"), type: "", quantity: 1, source: "" });
    }
    await this.document.update({ "system.parts": parts, ...update });
  };
  openAddMenu(this, target, { blankLabel: T("addBlank"), groups: await listItemLibrary({ type: "gear" }), cls: "part-add-menu", onPick: add });
}

/** The + of the tags: a menu of the shared vocabulary (rules/tags.mjs), grouped by what the tag says (the general ones, which are only for an item no specific tag fits, last), without the tags the item has already. Nothing is typed. */
function onAddTag(event, target) {
  const has = new Set(this.document._source.system.tags ?? []);
  const groups = [...Object.entries(TAG_VOCABULARY), ["general", generalTags()]]
    .map(([axis, tags]) => ({ label: T(`tagGroup.${axis}`), entries: tags.filter(tag => !has.has(tag)).map(tag => ({ uuid: tag, name: tag })) }))
    .filter(group => group.entries.length);
  openSearchMenu(this, target, { groups, images: false, cls: "tag-add-menu", onPick: (tag) => { if (tag) return this.document.update({ "system.tags": [...(this.document._source.system.tags ?? []), tag] }); } });
}

/** The cross of a tag: take it off the item. */
function onRemoveTag(event, target) {
  const tag = target.dataset.tag;
  return this.document.update({ "system.tags": (this.document._source.system.tags ?? []).filter(own => own !== tag) });
}

/** Delete a part and the item data kept for it. */
async function onDeletePart(event, target) {
  const index = Number(target.closest("[data-part-index]")?.dataset.partIndex);
  const parts = foundry.utils.deepClone(this.document._source.system.parts ?? []);
  const [gone] = parts.splice(index, 1);
  if (!gone) return;
  await this.document.update({ "system.parts": parts, ...unset(`system.partData.${gone.id}`) });
}

/** A button of the tab: destroy the item this way. */
async function onDestroyWith(event, target) {
  const actor = this.document.parent;
  if (actor?.documentName !== "Actor") return;
  await destroyItem(actor, this.document, target.dataset.type ?? "");
  this.close();
}

/** The click actions of the tab, for DEFAULT_OPTIONS.actions of the sheet. */
export const PARTS_ACTIONS = { addPart: onAddPart, deletePart: onDeletePart, destroyWith: onDestroyWith, addTag: onAddTag, removeTag: onRemoveTag };
