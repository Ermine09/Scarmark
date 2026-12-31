/** The sheet of the container actor (chest, stash, merchant): the Contents tab, and for the GM a Trap tab while the container is rigged. */
import ScarmarkActorSheetBase from "./actor-sheet-base.mjs";
import { tabsConfig, partsConfig } from "./sheet-layout.mjs";
import { ActionsPanelMixin } from "./actions/action-panel.mjs";
import { TrapTabMixin, TRAP_TAB_TEMPLATE, TRAP_FORM_TEMPLATES } from "./trap-form.mjs";
import { inspectTrap } from "../helpers/trap-trigger.mjs";
import { ownedCharacters, takerCharacter } from "../helpers/characters.mjs";
import { requestChestTake } from "../helpers/chests.mjs";
import { requestContainerTake, isPile } from "../helpers/piles.mjs";
import { runTaken } from "../helpers/taken.mjs";
import { warn } from "../helpers/notify.mjs";

/** The tabs only the GM sees: the Trap tab, which exists only while the container is rigged. */
const GM_ONLY = ["trap"];

/**
 * Sheet for the "container" ACTOR type (loot chest / stash / merchant). A Contents tab that reuses the Character Gear tab (gear.hbs) plus a Max Capacity field in the header, and for the GM, while Rigged is ticked, a Trap tab (sheets/trap-form.mjs). Inherits all the gear actions (add/edit/delete/store/...) from the base sheet; being stat-less, the attribute/combat/skill blocks are simply empty (attributeKeys/skillCategories return [], prepareCombat in actor-context.mjs returns early).
 */
export default class ScarmarkContainerActorSheet extends TrapTabMixin(ActionsPanelMixin(ScarmarkActorSheetBase), { gmOnly: GM_ONLY }) {

  static DEFAULT_OPTIONS = {
    classes: ["container-actor"],
    position: { width: 720, height: 620 },
    actions: { takeChest: ScarmarkContainerActorSheet.#onTakeChest, takeItem: ScarmarkContainerActorSheet.#onTakeItem }
  };

  // Reuse the "gear" tab id so gear.hbs renders unchanged; label it Contents.
  static TABS = tabsConfig(["gear", "trap"], { initial: "gear", labels: { gear: "SCARMARK.Tabs.contents" } });

  static PARTS = (() => {
    const parts = partsConfig(["gear", "trap"], { header: "container-header" });
    Object.assign(parts.trap, { template: TRAP_TAB_TEMPLATE, templates: TRAP_FORM_TEMPLATES });
    return parts;
  })();

  /** @override - a container has no attributes. */
  get attributeKeys() {
    return [];
  }

  /** @override - a container has no skills. */
  get skillCategories() {
    return [];
  }

  /** @override The GM ticks Movable; a player who can open a movable chest gets a button to take it (not for a pile of dropped items, which is taken item by item, and only when they have a character to take it with). */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const pile = isPile(this.document);
    context.hideGearSummary = true;
    context.canSetMovable = game.user.isGM && !pile;
    // Only the GM sees (and may tick) Rigged: a player must not learn that a chest is trapped.
    context.canSetRigged = game.user.isGM && !pile;
    context.canTakeChest = this.document.system.movable === true && !pile && !game.user.isGM && ownedCharacters().length > 0;
    return context;
  }

  /** The Take button: the GM moves the chest into the user's character, whose own character comes first, and the sheet closes. */
  static async #onTakeChest() {
    const [character] = ownedCharacters();
    if (!character) return;
    const answer = await requestChestTake({ actorUuid: this.document.uuid, targetUuid: character.uuid });
    if (!answer) return;
    if (!answer.ok) return warn(`SCARMARK.Loot.refused.${answer.reason}`);
    ui.notifications.info(game.i18n.format("SCARMARK.Container.chestTaken", { name: answer.name, character: character.name }));
    this.close();
  }

  /** The Take button of a row: the item (with what it holds) moves into the character of the selected token, or the user's own character when no token of theirs is selected. The "taken" actions of the item then run, as that character. */
  static async #onTakeItem(event, target) {
    const itemId = target.closest("[data-item-id]")?.dataset.itemId;
    const character = takerCharacter();
    if (!character) return warn("SCARMARK.Container.noTaker");
    if (!itemId) return;
    const answer = await requestContainerTake({ actorUuid: this.document.uuid, itemId, targetUuid: character.uuid });
    if (!answer) return;
    if (!answer.ok) return warn(`SCARMARK.Loot.refused.${answer.reason}`);
    ui.notifications.info(game.i18n.format("SCARMARK.Container.itemTaken", { character: character.name, item: answer.taken }));
    await runTaken(answer.copyUuid, character.uuid);
  }

  /** @override A player opening a rigged container sets off its "is inspected" behaviors, as their character. */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    inspectTrap(this.document);
  }
}
