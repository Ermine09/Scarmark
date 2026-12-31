/**
 * The patrol style of one token (docs/PATROLS.md "Settings of a token"), opened from the list of guards. The actor's style is the default; the first change here gives the token a complete copy of its own (flag `patrol`, key `settings`), so tokens of one actor can patrol differently. The fields are the ones of the actor sheet's patrol tab (templates/actor/parts/patrol.hbs). One window per token.
 */
import { TEMPLATE_DIR } from "../constants.mjs";
import { patrolTabContext } from "../view/patrol-view.mjs";
import { patrolSettingsOf, withReactionParam } from "../rules/index.mjs";
import { patrolSettings, ownPatrolSettings, setOwnPatrolSettings, clearOwnPatrolSettings } from "../helpers/patrol-settings.mjs";
import { patrolPathContext } from "../view/patrol-path-view.mjs";
import { pathOf } from "../helpers/patrol-path.mjs";
import { openPatrolSheet, wireSliderOutputs, wireSteppers, wireCopyButtons, wireLevelControls, wirePathControls } from "./patrol-tab.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const PATROL_PARTIAL = `${TEMPLATE_DIR}actor/parts/patrol.hbs`;

/** The open windows by token uuid. */
const windows = new Map();

/**
 * Open the patrol style of a token, or bring its window to the front.
 *
 * @param {TokenDocument} token
 */
export function openPatrolTokenEditor(token) {
  if (!token) return;
  const open = windows.get(token.uuid);
  // A window that is still drawing for the first time counts as open too: a quick second click does not open another.
  if (open) {
    if (open.rendered) open.bringToFront();
    return;
  }
  const win = new PatrolTokenEditor(token);
  windows.set(token.uuid, win);
  Promise.resolve(win.render({ force: true })).catch(err => {
    console.error("Scarmark | the patrol style of a token could not be opened", err);
    if (windows.get(token.uuid) === win) windows.delete(token.uuid);
  });
}

class PatrolTokenEditor extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["scarmark", "sheet", "patrol-token-editor"],
    position: { width: 460, height: 640 },
    window: { resizable: true, icon: "fa-solid fa-person-walking-arrow-loop-left" },
    form: { handler: PatrolTokenEditor.#onSubmit, submitOnChange: true, closeOnSubmit: false },
    actions: { resetStyle: PatrolTokenEditor.#resetStyle, openActor: PatrolTokenEditor.#openActor }
  };

  static PARTS = { body: { template: `${TEMPLATE_DIR}dialogs/patrol-token.hbs`, templates: [PATROL_PARTIAL] } };

  /** Writes go one after the other, each from the settings the one before left, so a form change and a reaction parameter never overwrite each other. */
  #queue = Promise.resolve();

  /** Hook ids that redraw the window. */
  #hooks = [];

  /** The alert level the window shows and edits; null while it is the one the guard is on. */
  #editLevel = null;

  /** @param {TokenDocument} token */
  constructor(token) {
    super({ id: `scarmark-patrol-token-${token.id}` });
    this.token = token;
  }

  /** @override */
  get title() {
    return game.i18n.format("SCARMARK.Patrol.tokenTitle", { name: this.token.name });
  }

  /** @override */
  async _prepareContext() {
    const unit = canvas.scene?.grid?.units || game.i18n.localize("SCARMARK.Patrol.unitsFallback");
    return { tab: { active: true }, patrolScope: "SCARMARK.Patrol.scopeToken", own: Boolean(ownPatrolSettings(this.token)), patrolTab: patrolTabContext(patrolSettings(this.token), unit, this.#editLevel), patrolPath: patrolPathContext(this.token, pathOf(this.token), unit) };
  }

  /** @override The window follows a change made elsewhere (the speed slider of the list writes the style it shows). */
  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    // A patrolling token updates its position all the time: only a change of a style redraws the window.
    const follow = (doc, changes) => {
      if (this.rendered && (doc.id === this.token.id || doc.id === this.token.actor?.id) && ["flags.scarmark.patrol", "delta.system.patrol", "system.patrol"].some(path => foundry.utils.hasProperty(changes, path))) void this.render();
    };
    this.#hooks = [["updateToken", follow], ["updateActor", follow]].map(([name, fn]) => [name, Hooks.on(name, fn)]);
  }

  /** @override A reaction parameter writes the whole list of reactions of its cone. */
  _onRender(context, options) {
    super._onRender(context, options);
    wireSliderOutputs(this.element);
    wireSteppers(this.element);
    wireLevelControls(this.element, {
      edit: level => { this.#editLevel = level; void this.render(); },
      use: level => void this.#write(() => ({ awareness: level }))
    });
    wirePathControls(this.element, this.token);
    wireCopyButtons(this.element, { id: this.token.id, name: this.token.name }, () => patrolSettings(this.token));
    for (const input of this.element.querySelectorAll("[data-patrol-param]")) input.addEventListener("change", () => this.#write(current => {
      const { patrolCone: cone, patrolIndex, patrolParam: param, patrolLevel: level } = input.dataset;
      const list = withReactionParam(current.profiles[level]?.reactions[cone], Number(patrolIndex), param, input.value);
      return list ? { profiles: { [level]: { reactions: { [cone]: list } } } } : null;
    }));
  }

  /** Write a change on top of the settings as they are when it is its turn (null from `change` = nothing to write), then draw the window again. */
  #write(change) {
    this.#queue = this.#queue.then(async () => {
      const current = patrolSettings(this.token);
      const changed = change(current);
      if (!changed) return;
      await setOwnPatrolSettings(this.token, patrolSettingsOf(current, changed));
    }).catch(err => console.warn("Scarmark | patrols: saving the style of a token failed", err));
    return this.#queue;
  }

  static async #onSubmit(event, form, formData) {
    const fields = foundry.utils.expandObject(formData.object).system?.patrol ?? {};
    await this.#write(() => fields);
  }

  static async #resetStyle() {
    await this.#queue;
    await clearOwnPatrolSettings(this.token);
    await this.render();
  }

  static #openActor() {
    void openPatrolSheet(this.token.actor);
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    for (const [name, id] of this.#hooks) Hooks.off(name, id);
    this.#hooks = [];
    windows.delete(this.token.uuid);
  }
}
