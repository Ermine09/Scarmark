/** The combat panel, docked under the time panel while the viewed scene has a combat: the round, whose turn it is, the fighters and, for a GM, the buttons that run the combat. Compact shows only who is acting. A player whose character bleeds heavily is told so in it, and gets it for that line alone when there is no combat. */

import { SETTINGS, FLAGS, TEMPLATE_DIR } from "../constants.mjs";
import { PANEL_NAME_LENGTH } from "../config/index.mjs";
import { combatPanelView, bleedingNames, shortName } from "../view/combat-panel-view.mjs";
import { actingCombatant, declareSurprise } from "../helpers/combat/turn.mjs";
import { isHidden, isOut } from "../helpers/combat/initiative.mjs";
import { isBleeding, onBleedingChange } from "../helpers/bleeding.mjs";
import { isDown } from "../helpers/statuses.mjs";
import { benchTokens, changesListing, join } from "../helpers/combat/tracker.mjs";
import { placePanel, dockPanel, dragPanel, sideColumn, panelMemory } from "./floating-panel.mjs";
import { followWindowTheme } from "./panel-theme.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** The player's own characters that bleed heavily. */
const myBleeding = () => bleedingNames(game.actors.contents, game.user.isGM, isBleeding);

const { read: panelState, remember: rememberPanel } = panelMemory(SETTINGS.combatPanel);

/** Into the side column, under the time panel when that is docked there. */
function dock(element) {
  const column = sideColumn();
  const clock = column.querySelector(":scope > #scarmark-time");
  if (clock) clock.after(element);
  else column.prepend(element);
}

/** The GM's buttons that step through the combat; `full` ones are left out of the compact panel. */
const STEPS = [
  { action: "prevRound", icon: "fa-backward-fast", full: true },
  { action: "prevTurn", icon: "fa-backward-step" },
  { action: "nextTurn", icon: "fa-forward-step" },
  { action: "nextRound", icon: "fa-forward-fast", full: true }
];

/** A combatant as view/combat-panel-view.mjs takes it. */
const fighterOf = (c) => ({
  id: c.id,
  name: c.name,
  img: c.token?.texture.src ?? c.img,
  hidden: isHidden(c),
  out: isOut(c),
  own: !game.user.isGM && Boolean(c.actor?.isOwner),
  joinedRound: c.getFlag(FLAGS.scope, FLAGS.joinedRound) ?? 1
});

class CombatPanel extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "scarmark-combat",
    classes: ["scarmark", "sm-combat"],
    window: { frame: false, positioned: false },
    actions: {
      size: CombatPanel.#onSize,
      start: () => game.combat?.startCombat(),
      surprise: () => game.combat && declareSurprise(game.combat),
      prevRound: () => game.combat?.previousRound(),
      prevTurn: () => game.combat?.previousTurn(),
      nextTurn: () => game.combat?.nextTurn(),
      nextRound: () => game.combat?.nextRound(),
      end: () => game.combat?.endCombat()
    }
  };

  static PARTS = { body: { template: `${TEMPLATE_DIR}dialogs/combat-panel.hbs` } };

  /** @override */
  async _prepareContext() {
    const combat = game.combat;
    const { isGM } = game.user;
    const round = combat?.round ?? 0;
    const compact = panelState().compact === true;
    const actingId = combat ? actingCombatant(combat)?.id ?? null : null;
    const view = combatPanelView((combat?.turns ?? []).map(fighterOf), { isGM, actingId, round });
    return {
      ...view,
      severalOwn: view.own.length > 1,
      actingName: view.acting ? shortName(view.acting.name, PANEL_NAME_LENGTH) : "",
      inCombat: Boolean(combat),
      bleeding: myBleeding(),
      round,
      started: Boolean(combat?.started),
      preparing: !combat?.started && !actingId,
      isGM,
      compact,
      steps: STEPS.filter(step => !(compact && step.full)).map(step => ({ ...step, label: `SCARMARK.CombatPanel.${step.action}` })),
      bench: isGM && combat ? benchTokens(combat).filter(token => !isDown(token.actor)).map(({ id, name }) => ({ id, name })) : []
    };
  }

  /** @override Docked under the time panel, or floating where it was let go. */
  _insertElement(element) {
    document.getElementById(element.id)?.remove();
    if (panelState().pos) document.body.append(element);
    else dock(element);
  }

  /** @override */
  _onRender() {
    followWindowTheme(this.element);
    placePanel(this.element, panelState().pos);
    if (!this.element.dataset.movable) {
      this.element.dataset.movable = "true";
      this.element.addEventListener("pointerdown", event => dragPanel(event, this.element, pos => { if (pos) void rememberPanel({ pos }); }));
      // As on the time panel: a double click on the heading puts it back in its dock.
      this.element.addEventListener("dblclick", event => {
        if (!event.target.closest(".sm-combat-round")) return;
        void rememberPanel({ pos: null });
        dockPanel(this.element, dock);
      });
    }
    this.element.querySelector("select[name=add]")?.addEventListener("change", event => {
      const token = canvas.scene?.tokens.get(event.target.value);
      if (token && game.combat) void join(game.combat, token);
    });
  }

  static async #onSize() {
    await rememberPanel({ compact: panelState().compact !== true });
    this.render();
  }
}

let panel = null;

/** Show the panel while there is a combat or a bleeding character of the player, close it otherwise. */
export async function refreshCombatPanel() {
  if (!game.ready) return;
  if (game.combat || myBleeding().length) {
    panel ??= new CombatPanel();
    await panel.render({ force: true });
  } else if (panel?.rendered) await panel.close({ animate: false });
}

/** Register the hooks of the panel. */
export function registerCombatPanel() {
  // Several hooks fire at once (a new round): draw once when they are through.
  const refresh = foundry.utils.debounce(() => void refreshCombatPanel(), 100);
  const hooks = ["ready", "canvasReady", "createCombat", "updateCombat", "deleteCombat", "createCombatant", "updateCombatant", "deleteCombatant", "createToken", "deleteToken"];
  for (const hook of hooks) Hooks.on(hook, () => refresh());
  Hooks.on("updateToken", (token, changes) => { if (changesListing(changes)) refresh(); });
  onBleedingChange(refresh);
}
