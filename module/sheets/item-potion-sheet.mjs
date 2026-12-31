/** Sheet of a potion: what it is and what it can be used on (Details), its lines grouped by target (Effects). */
import { TEMPLATE_DIR, FLAGS } from "../constants.mjs";
import { POTION_KINDS, POTION_TARGETS, POTION_TARGET_KEYS, INJURY_CAUSES, MIN_WOUND_LEVEL, MAX_WOUND_LEVEL } from "../config/index.mjs";
import { lineTarget, kindAllowsTarget } from "../rules/index.mjs";
import ScarmarkItemSheetBase from "./item-sheet-base.mjs";
import { itemSheetParts, effectsPart } from "./item-layout.mjs";
import { blankEffectData } from "./actions/effects.mjs";
import { openEffectMenu } from "./effect-menu.mjs";
import { copyLibraryEffect } from "../helpers/effect-library.mjs";
import { offTheForm } from "../helpers/form-fields.mjs";

const t = (key) => game.i18n.localize(key);

/** The cross of a kind-of-injury chip: take the kind off the potion. */
function onRemoveCause(event, target) {
  const own = this.document.system.woundCauses ?? [];
  return this.document.update({ "system.woundCauses": own.filter(cause => cause !== target.dataset.cause) });
}

/** The Add link of the lines of one target: the effect menu, as on every Effects tab (a blank effect or a copy of a library effect); what is picked becomes a line about that target (its flags say so, and a line never transfers). */
function onCreatePotionLine(event, target) {
  const kind = target.dataset.kind;
  if (!POTION_TARGETS[kind]) return undefined;
  const line = { [FLAGS.potionTarget]: kind, [FLAGS.effectType]: POTION_TARGETS[kind].effectType };
  return openEffectMenu(this, target, {
    blank: () => this.document.createEmbeddedDocuments("ActiveEffect", [{ ...blankEffectData(), transfer: false, flags: { [FLAGS.scope]: line } }]),
    apply: async (uuid) => {
      const copy = await copyLibraryEffect(this.document, uuid);
      if (copy) await copy.update({ [`flags.${FLAGS.scope}`]: line });
      return copy;
    }
  });
}

export default class ScarmarkPotionSheet extends ScarmarkItemSheetBase {

  static DEFAULT_OPTIONS = {
    classes: ["potion"],
    position: { width: 520, height: 680 },
    actions: { createPotionLine: onCreatePotionLine, removePotionCause: onRemoveCause }
  };

  // Details and Effects only: a potion's effects are its lines, it has no Actions tab.
  static TABS = { primary: { tabs: [{ id: "details", label: "SCARMARK.Tabs.details" }, { id: "effects", label: "SCARMARK.Tabs.effects" }], initial: "details" } };

  // The Effects tab has its own template (the lines grouped by target) with the partials of every Effects tab.
  static PARTS = itemSheetParts("potion/details", ["item-basics", "container-select", "details-tab", "notes-field", "key-field", "quantity-weight-value"], {
    effects: { ...effectsPart(), template: `${TEMPLATE_DIR}item/parts/potion-effects.hbs` }
  });

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { system } = this.document;
    context.kindOptions = Object.entries(POTION_KINDS).map(([value, label]) => ({ value, label: t(label), selected: value === system.kind }));
    // A target the kind cannot be used on is greyed out and shown unticked (a tick left from another kind is kept, and comes back with that kind).
    context.targetRows = POTION_TARGET_KEYS.map(key => {
      const allowed = kindAllowsTarget(system.kind, key);
      return { key, label: t(POTION_TARGETS[key].label), checked: allowed && Boolean(system.targets?.[key]), disabled: !allowed };
    });
    // The kinds of injury: the picked ones as chips with a cross, the rest in the dropdown.
    const picked = system.woundCauses ?? [];
    context.causeChips = picked.filter(value => INJURY_CAUSES[value]).map(value => ({ value, label: t(INJURY_CAUSES[value]) }));
    context.causeOptions = Object.entries(INJURY_CAUSES).filter(([value]) => !picked.includes(value)).map(([value, label]) => ({ value, label: t(label) }));
    context.levelRange = { min: MIN_WOUND_LEVEL, max: MAX_WOUND_LEVEL };
    // The lines by target: every ticked target, and any target that has lines left over from a tick that was taken off (so none are lost from view).
    const effects = context.effects;
    context.potionGroups = POTION_TARGET_KEYS
      .map(key => ({ key, label: t(POTION_TARGETS[key].heading), ticked: Boolean(system.targets?.[key]), lines: effects.filter(effect => lineTarget(effect) === key) }))
      .filter(group => group.ticked || group.lines.length);
    context.otherEffects = effects.filter(effect => !lineTarget(effect));
    return context;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    // The kind dropdown is not a stored field: a pick adds the kind to the list, and its change must not reach the form's submit.
    const picker = this.element.querySelector("select.potion-cause-picker");
    offTheForm(picker, () => {
      const value = picker.value;
      if (!value || !INJURY_CAUSES[value]) return;
      const own = this.document.system.woundCauses ?? [];
      if (!own.includes(value)) this.document.update({ "system.woundCauses": [...own, value] });
    });
  }
}
