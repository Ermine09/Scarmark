/**
 * The effect sheet: one form for an Active Effect of this system. It replaces Foundry's own window so the choices make sense together: what the effect is about (character, gear, weapon, armor, wound; on an item only that item's kind or the character), how it works (ongoing: stays in Effects; immediate: rewrites the value in the sheet once), the changes (stat, add or set, value, priority), how long it lasts, and for a weapon the poison it carries.
 *
 * The form saves on every change, and the choices (about, kind) redraw it, so it needs no script of its own: the view model (view/effect-sheet-view.mjs) decides what is shown, the template (templates/effect/sheet.hbs) prints it.
 */
import { POTION_TARGETS } from "../config/index.mjs";
import { TEMPLATE_DIR, FLAGS } from "../constants.mjs";
import { ALTERATION_REPAIR, ALTERABLE_ITEM_TYPES, EFFECT_TARGET_CHARACTER } from "../config/index.mjs";
import { effectFlags, additiveRollChanges, effectTags, expandEffectTags } from "../rules/index.mjs";
import { EFFECT_TAG_VOCABULARY, effectGeneralTags } from "../config/effect-tags.mjs";
import { buildEffectTypes, rowsForType, transfersToOwner } from "../view/effects-view.mjs";
import { buildEffectSheet } from "../view/effect-sheet-view.mjs";
import { listActionTests } from "../helpers/action-tests.mjs";
import { listSkills } from "../helpers/skills.mjs";
import { listEffectLibrary, listPoisonInjuries } from "../helpers/effect-library.mjs";
import { onEditImage } from "./actions/effects.mjs";
import { wireSearchPickers, openSearchMenu } from "./effect-menu.mjs";
import { syncChildrenOf } from "../helpers/library-sync.mjs";
import { inUnlockedPack } from "../helpers/packs.mjs";
import { makeAccessible } from "./a11y.mjs";

const { HandlebarsApplicationMixin, DocumentSheetV2 } = foundry.applications.api;
const localize = (key) => game.i18n.localize(key);

/** The changes of the effect as plain data. */
const currentChanges = (effect) => effect.toObject().system.changes ?? [];

/** Add a change row, with the first stat of the effect's type chosen (a stat roll-down has no blank option). */
function onAddChange() {
  return this.document.update({ "system.changes": [...currentChanges(this.document), { key: this.firstStat(), type: "add", value: "", phase: "initial", priority: null }] });
}

/** Delete the change row that was clicked. */
function onDeleteChange(event, target) {
  const index = Number(target.dataset.index);
  return this.document.update({ "system.changes": currentChanges(this.document).filter((change, i) => i !== index) });
}

/** Make every copy of this library effect, anywhere in the world, identical to it again (shows what would change first). Only offered when the effect itself lives in a compendium. */
function onSyncChildren() {
  return syncChildrenOf(this.document);
}

/** The shown name of an effect tag: its name in the language, or the tag itself when it is one nobody listed. */
const tagLabel = (tag) => (game.i18n.has(`SCARMARK.EffectTag.${tag}`) ? game.i18n.localize(`SCARMARK.EffectTag.${tag}`) : tag);

/** The tags stored on an effect (its flags, not its statuses). */
const storedTags = (effect) => [...(Array.isArray(effect.getFlag(FLAGS.scope, FLAGS.tags)) ? effect.getFlag(FLAGS.scope, FLAGS.tags) : [])];

/** The + of the tags: a menu of the vocabulary (config/effect-tags.mjs) by axis, the general tags last, without the tags the effect has already. Nothing is typed. */
function onAddTag(event, target) {
  const has = new Set(storedTags(this.document));
  const groups = [...Object.entries(EFFECT_TAG_VOCABULARY), ["general", effectGeneralTags()]]
    .map(([axis, tags]) => ({ label: localize(`SCARMARK.EffectTagGroup.${axis}`), entries: tags.filter(tag => !has.has(tag)).map(tag => ({ uuid: tag, name: tagLabel(tag) })) }))
    .filter(group => group.entries.length);
  openSearchMenu(this, target, { groups, images: false, cls: "tag-add-menu", onPick: (tag) => { if (tag) return this.document.setFlag(FLAGS.scope, FLAGS.tags, [...has, tag]); } });
}

/** The cross of a tag: take it off the effect. */
function onRemoveTag(event, target) {
  return this.document.setFlag(FLAGS.scope, FLAGS.tags, storedTags(this.document).filter(own => own !== target.dataset.tag));
}

export default class ScarmarkEffectSheet extends HandlebarsApplicationMixin(DocumentSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "sheet", "effect-sheet"],
    position: { width: 640, height: "auto" },
    window: { resizable: true, icon: "fa-solid fa-wand-magic-sparkles" },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: { editImage: onEditImage, addChange: onAddChange, deleteChange: onDeleteChange, syncChildren: onSyncChildren, addTag: onAddTag, removeTag: onRemoveTag }
  };

  static PARTS = {
    body: { template: `${TEMPLATE_DIR}effect/sheet.hbs` }
  };

  /** @override */
  get title() {
    return this.document.name || localize("SCARMARK.Effect.new");
  }

  /** The stats per type for this effect (effects-view.mjs). */
  #picker() {
    return buildEffectTypes(this.document, { skillNames: listSkills(), localize });
  }

  /** The view model of the sheet for the stored effect (without the lists only the roll-downs of the actions need). */
  #view(extra = {}) {
    const onItem = this.document.parent?.documentName === "Item";
    return buildEffectSheet(this.document.toObject(), { picker: this.#picker(), localize, onItem, parentType: onItem ? this.document.parent.type : "", ...extra });
  }

  /**
   * The line of a potion (an effect of a potion item that is a line for a target): what it is about is fixed by its target, and it has a wait before it starts, a text for the chat when it ends and one other effect of the potion that follows it.
   */
  #potionLine(context) {
    const parent = this.document.parent;
    const scope = this.document.flags?.[FLAGS.scope] ?? {};
    context.potionLine = null;
    if (parent?.documentName !== "Item" || parent.type !== "potion" || !scope[FLAGS.potionTarget]) return;
    const type = POTION_TARGETS[scope[FLAGS.potionTarget]]?.effectType;
    if (type) context.typeOptions = context.typeOptions.filter(option => option.value === type);
    const others = parent.effects.filter(effect => effect.id !== this.document.id && effect.flags?.[FLAGS.scope]?.[FLAGS.potionTarget] === scope[FLAGS.potionTarget]);
    context.potionLine = {
      delay: scope[FLAGS.delayMinutes] ?? "",
      endMessage: scope[FLAGS.endMessage] ?? "",
      followers: [{ value: "", label: localize("SCARMARK.Potion.noFollower"), selected: !scope[FLAGS.followedBy] }, ...others.map(effect => ({ value: effect.id, label: effect.name, selected: effect.id === scope[FLAGS.followedBy] }))]
    };
  }

  /** The first stat the effect can change: what a new change row, or a row with no stat, starts with. */
  firstStat() {
    return this.#view().firstKey;
  }

  /**
   * The stat of a change is chosen from a menu with a search field (the one of the Add buttons), not from a long roll-down: a click on the stat, or Enter, Space or an arrow key on it, opens the menu. The roll-down stays in the form and gets the value, so the sheet saves and redraws as it always did.
   */
  #wireStatPickers() {
    if (!this.isEditable) return;
    wireSearchPickers(this, this.element.querySelectorAll('select[name$=".key"]'));
  }

  /** @override A change with no stat (an older effect, or one made by a macro) shows the first stat, so that is what it gets. */
  _onRender(context, options) {
    super._onRender(context, options);
    this.#wireStatPickers();
    const changes = currentChanges(this.document);
    const key = this.firstStat();
    if (this.isEditable && inUnlockedPack(this.document) && key && changes.some(change => !change.key)) {
      this.document.update({ "system.changes": changes.map(change => (change.key ? change : { ...change, key })) }).catch(error => console.warn("Scarmark | could not fill in the stats of the effect", error));
    }
    makeAccessible(this.element);
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const [tests, effects, poisons] = await Promise.all([listActionTests(), listEffectLibrary(), listPoisonInjuries()]);
    const library = [...effects, ...poisons];
    // Only a GM, and only for an effect that is itself a library entry (it lives in a compendium): a plain effect on a character or an item is not one to synchronize anything from.
    context.canSyncChildren = Boolean(game.user.isGM && this.document.inCompendium);
    // The tags as chips: the stored ones with a cross, then the ones the effect counts as without storing them (its statuses and the parents of its tags) faded.
    const stored = storedTags(this.document);
    context.tagChips = stored.map(tag => ({ tag, label: tagLabel(tag) }));
    context.derivedTagChips = expandEffectTags(effectTags(this.document)).filter(tag => !stored.includes(tag)).map(tag => ({ tag, label: tagLabel(tag) }));
    context.editableTags = this.isEditable;
    Object.assign(context, this.#view({ tests, library }));
    this.#potionLine(context);
    return context;
  }

  /**
   * @override
   * Turn the form into the effect's data: the kind and repair choices become flags, an effect that is immediate or about an item never transfers to the owner, one just made about the character on an item that hands effects on does (transfersToOwner), and picking another type drops the change rows its stats do not offer.
   */
  _processFormData(event, form, formData) {
    const data = foundry.utils.expandObject(super._processFormData(event, form, formData) ?? formData.object);
    const scope = effectFlags(data);
    const type = scope[FLAGS.effectType] ?? EFFECT_TARGET_CHARACTER;
    scope[FLAGS.immediate] = scope.kind === "immediate";
    scope[FLAGS.alteration] = scope[FLAGS.immediate] && ALTERABLE_ITEM_TYPES.includes(type) && data.repair ? ALTERATION_REPAIR : "";
    delete scope.kind;
    delete data.repair;
    const picker = this.#picker();
    const before = this.document.getFlag(FLAGS.scope, FLAGS.effectType) ?? picker.start;
    const item = this.document.parent?.documentName === "Item" ? this.document.parent : null;
    if (scope[FLAGS.immediate] || type !== EFFECT_TARGET_CHARACTER) data.transfer = false;
    // Just made about the character on an item that hands effects on: it passes to the owner (the Transfer tick can take it back).
    else if (before !== type && item && transfersToOwner(item)) data.transfer = true;
    if (scope[FLAGS.immediate]) scope[FLAGS.unique] = false;
    if (data.system?.changes) {
      data.system.changes = additiveRollChanges(rowsForType(Object.values(data.system.changes), picker, type, before !== type));
    }
    data.flags = { ...(data.flags ?? {}), [FLAGS.scope]: scope };
    return data;
  }
}
