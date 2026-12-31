/**
 * The patrol tab (docs/PATROLS.md "UI"): the mixin of the creature, NPC and animal sheets that adds the GM-only checkbox Hlídkuje to the header (whether the creature may patrol at all: it puts it in the list of guards and shows the tab; the walking itself is switched in the list or the token HUD) and the GM-only tab Hlídkování, shown only while Hlídkuje is ticked (templates/actor/parts/patrol.hbs, view/patrol-view.mjs). Its fields are plain form fields of system.patrol, except the parameters of the reactions: a form cannot address one element of a stored list, so a change of one writes the whole list of its cone.
 */
import { patrolTabContext, sliderText, wedgePath } from "../view/patrol-view.mjs";
import { withReactionParam, patrolSettingsOf } from "../rules/index.mjs";
import { visibleFor, PLAY_TABS } from "./sheet-layout.mjs";
import { setPatrolEnabled } from "../foundry/patrol-director.mjs";
import { patrolPathContext } from "../view/patrol-path-view.mjs";
import { pathOf, removePathPoint, setPathOptions } from "../helpers/patrol-path.mjs";
import { beginPlacingPoint, beginCopyingPath, beginCopying } from "../helpers/patrol-path-markers.mjs";
import { copyStyleSection, setActorStyleValue, patrolEnabledActor } from "../helpers/patrol-settings.mjs";

/** The Hlídkuje switches (in the header, which a render of the tab leaves in place) that already listen. */
const wiredSwitches = new WeakSet();

/** The number beside a slider (and the wedge that shows an angle) follows the slider while it is dragged (the value itself is saved when it is let go, with the rest of the form). The wedge of a slider that is a half angle (`data-wedge-factor`) is that many times as wide. */
export function wireSliderOutputs(root) {
  for (const input of root.querySelectorAll("[data-patrol-slider]")) {
    const show = () => {
      const field = input.closest("label");
      const out = field?.querySelector("output");
      if (out) out.textContent = sliderText(input.dataset.patrolSlider, input.value);
      field?.querySelector("[data-patrol-wedge]")?.setAttribute("d", wedgePath(Number(input.value) * Number(input.dataset.wedgeFactor || 1)));
    };
    input.addEventListener("input", show);
    show();
  }
}

/**
 * Wire the controls of the path section (templates/actor/parts/patrol.hbs): they have no name (they are not fields of the actor), each one writes the token's flag. Used by the actor sheet and by the style window of a token.
 *
 * @param {HTMLElement} root the sheet or window
 * @param {TokenDocument|null} token the token whose path the section edits
 */
export function wirePathControls(root, token) {
  const on = (selector, event, handler) => {
    for (const el of root.querySelectorAll(selector)) el.addEventListener(event, () => void Promise.resolve(handler(el)).catch(err => console.warn("Scarmark | patrols: the path could not be changed", err)));
  };
  on("[data-path-add]", "click", () => token && beginPlacingPoint(token));
  on("[data-path-copy]", "click", () => token && beginCopyingPath(token));
  on("[data-path-remove]", "click", el => token && removePathPoint(token, Number(el.dataset.pathRemove)));
  on("[data-path-loop]", "click", el => token && setPathOptions(token, { loop: el.value }));
  on("[data-path-mode]", "click", el => token && setPathOptions(token, { random: el.value === "random" }));
  on("[data-path-diameter]", "change", el => token && setPathOptions(token, { diameter: Number(el.value) }));
}

/** The number field beside a pair of - and + buttons (`data-step-for` names the field, `data-step` is how far one click goes): the change is announced like a typed one, so the form saves it. */
export function wireSteppers(root) {
  for (const button of root.querySelectorAll("[data-step-for]")) {
    button.addEventListener("click", () => {
      const field = root.querySelector(`[name="${button.dataset.stepFor}"]`);
      if (!field) return;
      const min = field.min === "" ? 0 : Number(field.min);
      field.value = Math.max(min, (Number(field.value) || 0) + Number(button.dataset.step));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
}

/**
 * Wire the "copy to another token" buttons of the movement and alert sections (`data-copy-section`): a click asks for tokens on the map and gives each the section of this style.
 *
 * @param {HTMLElement} root the sheet or window
 * @param {{id?: string, name: string}} source whose style it is (a clicked token with that id is skipped)
 * @param {() => object} settings the complete settings shown now
 */
export function wireCopyButtons(root, source, settings) {
  for (const button of root.querySelectorAll("[data-copy-section]")) {
    const section = button.dataset.copySection;
    button.addEventListener("click", () => beginCopying(source, `SCARMARK.Patrol.Copy.what.${section}`, target => copyStyleSection(settings(), target, section)));
  }
}

/**
 * Wire the alert level buttons: a click on a level says which one the tab shows and edits (`edit`), the link "use this level" makes the guard go by it (`use`).
 *
 * @param {HTMLElement} root the sheet or window
 * @param {{edit: (level: string) => void, use: (level: string) => void}} handlers
 */
export function wireLevelControls(root, { edit, use }) {
  for (const button of root.querySelectorAll("[data-patrol-level]")) button.addEventListener("click", () => edit(button.value));
  for (const link of root.querySelectorAll("[data-patrol-use-level]")) link.addEventListener("click", () => use(link.dataset.patrolUseLevel));
}

/** The id of the tab. */
const PATROL_TAB = "patrol";

/** The tabs of a sheet that can patrol: the play tabs and the patrol tab. */
export const PATROL_SHEET_TABS = [...PLAY_TABS, PATROL_TAB];

/**
 * Add the patrol tab to an actor sheet whose TABS and PARTS are built from PATROL_SHEET_TABS.
 *
 * @param {typeof foundry.applications.api.ApplicationV2} Base
 */
export const PatrolTabMixin = (Base) => class extends Base {
  /** The alert level the tab shows and edits; null while it is the one the guard is on. Not stored: closing the sheet forgets it. */
  #editLevel = null;

  /** Whether this actor may patrol (Hlídkuje is ticked). */
  get patrolEnabled() {
    return patrolEnabledActor(this.document, this.patrolSwitchTokens);
  }

  /** Whether this user sees the tab: the GM, and only for an actor ticked Hlídkuje. */
  get patrolShown() {
    return game.user?.isGM === true && this.patrolEnabled;
  }

  /** The tokens Hlídkuje switches: the sheet's own token (the sheet of a token that is not linked), else the linked tokens of this actor on the current scene. */
  get patrolSwitchTokens() {
    const own = this.token ?? this.document.token ?? null;
    if (own) return [own];
    return canvas?.scene?.tokens.filter(token => token.actorLink && token.actorId === this.document.id) ?? [];
  }

  /** The token whose path the tab edits: the selected one of the sheet's tokens, else the first. */
  get patrolPathToken() {
    const tokens = this.patrolSwitchTokens;
    return tokens.find(token => token.object?.controlled) ?? tokens[0] ?? null;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.patrolCheckbox = game.user?.isGM === true;
    context.patrolSwitch = { on: this.patrolEnabled, hint: game.i18n.localize("SCARMARK.Patrol.switchHint") };
    // The complete settings (the defaults under what is stored): an actor that never had a style shows the defaults, not an empty tab.
    const pathToken = this.patrolPathToken;
    if (this.patrolShown) context.patrolPath = patrolPathContext(pathToken, pathOf(pathToken), canvas.scene?.grid?.units || game.i18n.localize("SCARMARK.Patrol.unitsFallback"));
    if (this.patrolShown) context.patrolScope = "SCARMARK.Patrol.scopeActor";
    if (this.patrolShown) context.patrolTab = patrolTabContext(patrolSettingsOf(this.document.system.patrol, null), canvas.scene?.grid?.units || game.i18n.localize("SCARMARK.Patrol.unitsFallback"), this.#editLevel);
    return context;
  }

  /** @override A reaction parameter writes the whole list of reactions of its cone. */
  _onRender(context, options) {
    super._onRender(context, options);
    for (const input of this.element.querySelectorAll("[data-patrol-param]")) input.addEventListener("change", () => void this.#writeReactionParam(input));
    wireSliderOutputs(this.element);
    wireSteppers(this.element);
    wireLevelControls(this.element, {
      edit: level => { this.#editLevel = level; void this.render(); },
      use: level => void setActorStyleValue(this.document, "awareness", level).then(() => this.render())
    });
    wirePathControls(this.element, this.patrolPathToken);
    wireCopyButtons(this.element, { id: this.patrolPathToken?.id, name: this.patrolPathToken?.name ?? this.document.name }, () => patrolSettingsOf(this.document.system.patrol, null));
    // Hlídkuje has no name, so the form never writes it: it ticks the actor (the tab, the list of guards); unticking stops its tokens.
    // The header is not redrawn with the tab, so a switch already wired keeps its one listener.
    for (const input of this.element.querySelectorAll("[data-patrol-switch]")) {
      if (wiredSwitches.has(input)) continue;
      wiredSwitches.add(input);
      input.addEventListener("change", event => {
        event.stopPropagation();
        setPatrolEnabled(this.document, input.checked)
          .then(() => this.render())
          .catch(err => {
            console.warn("Scarmark | patrols: Hlídkuje could not be changed", err);
            ui.notifications.error(game.i18n.localize("SCARMARK.Patrol.listFailed"));
          });
      });
    }
  }

  async #writeReactionParam(input) {
    const { patrolCone: cone, patrolIndex, patrolParam: param, patrolLevel: level } = input.dataset;
    const style = patrolSettingsOf(this.document.system.patrol, null);
    const path = `system.patrol.profiles.${level}.reactions.${cone}`;
    const list = withReactionParam(style.profiles[level]?.reactions[cone], Number(patrolIndex), param, input.value);
    if (list) await this.document.update({ [path]: list });
  }

  /** @override */
  _prepareTabs(group) {
    const tabs = super._prepareTabs(group);
    if (!this.patrolShown && tabs[PATROL_TAB]?.active) this.tabGroups[group] = this.constructor.TABS.primary.initial;
    return visibleFor(tabs, [PATROL_TAB], this.patrolShown ? [] : [PATROL_TAB]);
  }

  /** @override */
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    if (options.parts) options.parts = visibleFor(options.parts, [PATROL_TAB], this.patrolShown ? [] : [PATROL_TAB]);
  }
};

/**
 * Open an actor's sheet on its patrol tab (the token HUD button, the list of guards). For a token that is not linked pass the token's own actor, so its settings are the token's.
 *
 * @param {Actor} actor
 */
export async function openPatrolSheet(actor) {
  const sheet = actor?.sheet;
  if (!sheet) return;
  sheet.tabGroups.primary = PATROL_TAB;
  await sheet.render({ force: true });
  if (sheet.rendered && sheet.tabGroups.primary !== PATROL_TAB) sheet.changeTab(PATROL_TAB, "primary");
}
