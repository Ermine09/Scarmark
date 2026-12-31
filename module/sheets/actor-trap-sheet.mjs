/**
 * The sheet of a trap actor: who knows it, Pick up, the description and the trap form (sheets/trap-form.mjs). It is the GM's (a player's only with scripts/tools/debug-trap-editing.js on): a player's double click on the token is a disarm attempt (helpers/trap-trigger.mjs).
 */
import { TEMPLATE_DIR, FLAGS } from "../constants.mjs";
import { ActionsPanelMixin } from "./actions/action-panel.mjs";
import { trapFormContext, onTrapRender, TRAP_FORM_TEMPLATES } from "./trap-form.mjs";
import { takerCharacter } from "../helpers/characters.mjs";
import { requestTakeTrap, isTrapActor } from "../helpers/trap-actors.mjs";
import { withKnown, withoutKnown } from "../rules/index.mjs";
import { userEntry, userOfEntry } from "../helpers/trap-knowledge.mjs";
import { offTheForm } from "../helpers/form-fields.mjs";
import { warn } from "../helpers/notify.mjs";
import { onEditImage } from "./actions/effects.mjs";
import { makeAccessible } from "./a11y.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/** The one who knows the trap, taken off the list (the cross of its chip). */
async function onRemoveKnown(event, target) {
  const uuid = target.dataset.uuid;
  if (uuid) await this.document.update({ "system.knownBy": withoutKnown(this.document.system.knownBy, uuid) });
}

/** The "Add all players" button: every user who is not the GM knows the trap (those who knew it already stay once). */
async function onAddAllPlayers() {
  const entries = (game.users ?? []).filter(user => !user.isGM).map(user => userEntry(user.id));
  const known = entries.reduce((list, entry) => withKnown(list, entry), this.document.system.knownBy);
  await this.document.update({ "system.knownBy": known });
}

/** The name of a user in the list of those who know a trap: what their entry stands for. */
const userName = user => game.i18n.format(user.isGM ? "SCARMARK.TrapActor.knownGm" : "SCARMARK.TrapActor.knownPlayer", { name: user.name });

/** The creatures standing on the scene that the GM can add as knowing the trap: one entry per actor, those who know it already and other traps left out. */
function candidatesOf(known) {
  const seen = new Map();
  for (const token of canvas.scene?.tokens ?? []) {
    const actor = token.actor;
    if (!actor || isTrapActor(actor) || known.includes(actor.uuid) || seen.has(actor.uuid)) continue;
    seen.set(actor.uuid, token.name);
  }
  const creatures = [...seen].map(([uuid, name]) => ({ uuid, name })).sort((a, b) => a.name.localeCompare(b.name));
  // The creatures of a user: the GM's (nobody of the players owns them) or a player's characters.
  const users = (game.users ?? []).filter(user => !known.includes(userEntry(user.id))).map(user => ({ uuid: userEntry(user.id), name: userName(user) }));
  return [...users, ...creatures];
}

/** The Pick up button: the trap's token on the scene that is shown goes, and the trap goes into the character of the selected token (or the GM's own character) as its gear item. */
async function onPickUp() {
  const character = takerCharacter();
  if (!character) return warn("SCARMARK.Container.noTaker");
  const token = this.document.getActiveTokens?.()[0]?.document ?? null;
  if (!token) return warn("SCARMARK.TrapActor.noToken", { trap: this.document.name });
  const answer = await requestTakeTrap({ tokenUuid: token.uuid, targetUuid: character.uuid });
  if (!answer) return;
  if (!answer.ok) return warn(`SCARMARK.TrapActor.refused.${answer.reason}`, { trap: this.document.name });
  ui.notifications.info(game.i18n.format("SCARMARK.TrapActor.pickedUp", { trap: answer.name, actor: character.name }));
  this.close();
}

export default class ScarmarkTrapActorSheet extends ActionsPanelMixin(HandlebarsApplicationMixin(ActorSheetV2)) {

  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "sheet", "trap-actor"],
    position: { width: 640, height: 720 },
    window: { resizable: true, icon: "fa-solid fa-burst" },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: { pickUp: onPickUp, editImage: onEditImage, removeKnown: onRemoveKnown, addAllPlayers: onAddAllPlayers }
  };

  static PARTS = {
    body: { template: `${TEMPLATE_DIR}trap/actor-sheet.hbs`, templates: TRAP_FORM_TEMPLATES }
  };

  /** @override */
  get title() {
    return this.document.name;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const { system } = this.document;
    context.document = this.document;
    context.isOwner = this.document.isOwner;
    context.trap = await trapFormContext(this, "system");
    const nameOf = uuid => (userOfEntry(uuid) ? userName(userOfEntry(uuid)) : fromUuidSync(uuid)?.name ?? uuid);
    context.known = system.knownBy.map(nameOf).join(", ");
    // The GM adds and takes off the ones who know it: creatures, or a user (the placer is there from the start, and can be taken off).
    const placer = game.users?.get(this.document.getFlag(FLAGS.scope, FLAGS.placedBy) ?? "");
    context.placedBy = placer ? placer.name : "";
    context.canEditKnown = game.user.isGM && this.isEditable;
    context.knownList = system.knownBy.map(uuid => ({ uuid, name: nameOf(uuid) }));
    context.knownCandidates = candidatesOf(system.knownBy);
    context.canPickUp = game.user.isGM && Boolean(this.document.getActiveTokens?.().length);
    return context;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    onTrapRender(this, "system");
    // A select with no name: it is not a field of the actor, it adds the chosen one to the list at once.
    offTheForm(this.element.querySelector("[data-add-known]"), ({ target }) => {
      if (target.value) void this.document.update({ "system.knownBy": withKnown(this.document.system.knownBy, target.value) });
    });
    makeAccessible(this.element);
  }
}
