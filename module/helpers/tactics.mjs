/** The tactics in the combat helper dialog: a column with the tactics that are put into play (a click uses one for the attacker; the dialog stays open), and the "Show tactics" button in its header with the window it opens: the tactics by name, each expanding to its description, and for a tactic that has a rule of its own a "Use" button for the selected token. Using a tactic puts it into play: a short effect on the character (config/maneuvers.mjs TACTICS `apply`) and a line in the chat. The others are choices of the attack dialog (helpers/combat/attack.mjs). */
import { TACTICS, EFFECT_TARGET_CHARACTER } from "../config/index.mjs";
import { FLAGS } from "../constants.mjs";
import { esc } from "./escape.mjs";
import { localizer, collator } from "./i18n.mjs";
import { applyEffect, stampEffectData } from "./effect-library.mjs";
import { currentWorldTime } from "./world-time.mjs";
import { say } from "./chat.mjs";
import { warn } from "./notify.mjs";
import { registerCombatColumn } from "./combat-helper.mjs";
import { controlledActor } from "./dice/shared.mjs";

const T = localizer("SCARMARK.CombatHelper");

let win = null;
let registered = false;

/** The effect data of a tactic: its changes, lasting its rounds (until removed without), marked when it is a stance. */
function tacticEffect(tactic, origin) {
  const { changes = [], rounds, stance } = tactic.apply;
  return stampEffectData({
    name: game.i18n.localize(tactic.effectName),
    img: "icons/svg/combat.svg",
    disabled: false,
    transfer: false,
    duration: rounds ? { value: rounds, units: "rounds", expiry: "turnStart" } : {},
    system: { changes: changes.map(change => ({ key: change.key, type: change.type, value: String(change.value), phase: "initial", priority: null })) },
    flags: { [FLAGS.scope]: { [FLAGS.effectType]: EFFECT_TARGET_CHARACTER, [FLAGS.unique]: true, ...(stance ? { [FLAGS.stance]: true } : {}) } }
  }, { now: currentWorldTime(), origin });
}

/** Put a tactic into play for `actor`: the effect on it and a line in the chat. */
async function useTactic(tactic, actor) {
  if (!actor) return warn("SCARMARK.CombatHelper.tacticNoActor");
  if (!actor.isOwner) return warn("SCARMARK.Action.noPermission", { actor: actor.name });
  if (!(await applyEffect(actor, tacticEffect(tactic, actor.uuid)))) return;
  await say(actor, "SCARMARK.CombatHelper.tacticUsed", { actor: actor.name, tactic: game.i18n.localize(tactic.name) });
}

/** The "Use" line of a tactic that has a rule: the button. */
const useLine = (tactic) => (tactic.apply ? `
      <div class="sm-tactic-use">
        <button type="button" data-sm-tactic="${esc(tactic.id)}">${esc(T("useTactic"))}</button>
      </div>` : "");

/** Open the tactics window (or bring the open one to the front). */
function openTactics() {
  if (win?.rendered) {
    win.bringToFront();
    return;
  }
  const list = sortedTactics().map(tactic => `
    <details>
      <summary>${esc(game.i18n.localize(tactic.name))}</summary>
      <p>${esc(game.i18n.localize(tactic.description))}</p>${useLine(tactic)}
    </details>`).join("");

  win = new foundry.applications.api.DialogV2({
    window: { title: T("tacticsTitle") },
    position: { width: 420 },
    content: `<div class="sm-tactics">${list}</div>`,
    buttons: [{ action: "close", label: T("close"), default: true }]
  });
  void win.render({ force: true }).then(() => {
    win?.element?.addEventListener("click", (event) => {
      const button = event.target.closest?.("[data-sm-tactic]");
      if (!button) return;
      event.preventDefault();
      const tactic = TACTICS.find(entry => entry.id === button.dataset.smTactic);
      if (tactic) useTactic(tactic, controlledActor()).catch(error => console.error("Scarmark | tactic", error));
    });
  });
}

/** Add the button to a rendered combat helper dialog (the one that contains the .smch grid). */
function addTacticsButton(app, element) {
  if (!element?.querySelector?.(".smch") || element.querySelector(".sm-tactics-open")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sm-tactics-open";
  button.textContent = T("showTactics");
  button.addEventListener("click", openTactics);
  (app.window?.title ?? element.querySelector(".window-title"))?.after(button);
}

/** The tactics sorted by their shown names. */
const sortedTactics = () => [...TACTICS].sort((a, b) => collator().compare(game.i18n.localize(a.name), game.i18n.localize(b.name)));

/** Add the "Show tactics" button to every combat helper dialog and the tactics column next to the maneuvers (call once, at ready). */
export function registerTactics() {
  if (registered) return;
  registered = true;
  registerCombatColumn("tactics", {
    title: T("tacticsTitle"),
    order: 110,
    keepOpen: true,
    entries: () => sortedTactics().filter(tactic => tactic.apply).map(tactic => ({ id: tactic.id, name: game.i18n.localize(tactic.name), img: "icons/svg/combat.svg", tooltip: game.i18n.localize(tactic.description) })),
    async run(actor, _target, id) {
      const tactic = TACTICS.find(entry => entry.id === id);
      if (tactic?.apply) await useTactic(tactic, actor);
    }
  });
  Hooks.on("closeApplicationV2", (app) => { if (app === win) win = null; });
  Hooks.on("renderDialogV2", addTacticsButton);
}
