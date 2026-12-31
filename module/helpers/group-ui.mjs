/** Solidify group, what the GM sees: three buttons among the token controls (chain the selected tokens, unchain their whole groups, solidify the group under its leader), two buttons in the token HUD (release this token, make it the leader), a chain mark on every token of a group, a crown on its leader (not while the group is solidified), and the small pictures of the merged members on the leader token. */
import { SYSTEM_ID } from "../constants.mjs";
import { GROUP_MARK, GROUP_LEADER_MARK } from "../config/index.mjs";
import { groupOf, leaderOf, isLeader, isMerged, lockTokens, dissolveGroup, setLeader, clearLeader, mergeGroup, unmergeGroup, releaseToken } from "./group.mjs";
import { warn } from "./notify.mjs";
import { stateIconClasses } from "../rules/state-icon.mjs";
import { localizer } from "./i18n.mjs";
import { addTokenTool, paintToolIcon } from "./token-tools.mjs";
import { hideTokensWhen } from "./token-visibility.mjs";

const HIDDEN = Symbol("scarmarkGroupHidden");
const T = localizer("SCARMARK.Solidify");
/** The selected tokens' documents; none before the canvas is ready (the scene controls are drawn at setup, before any scene is shown). */
const selected = () => (canvas?.tokens?.controlled ?? []).map(placeable => placeable.document);

/** An action of a button, its failure reported in the console. */
const safely = (action) => () => action().catch(error => console.error("Scarmark | group action failed", error));

/** The first selected token that is in a group, or null (the user is told). */
function selectedMember() {
  const token = selected().find(selectedToken => groupOf(selectedToken).length);
  if (!token) warn("SCARMARK.Solidify.needGroup");
  return token ?? null;
}

/** The chain button: chain the selected tokens together (a token of another group leaves it). */
async function chainSelected() {
  const tokens = selected();
  if (tokens.length < 2) return warn("SCARMARK.Solidify.needTwo");
  await lockTokens(tokens);
}

/** The unchain button: the whole groups of the selected tokens are unchained. */
async function unchainSelected() {
  if (!selectedMember()) return;
  for (const token of selected()) if (groupOf(token).length) await dissolveGroup(token);
}

/** Whether the selection is chained already: tokens are selected and every one of them is in a group. */
const selectionChained = () => { const tokens = selected(); return tokens.length > 0 && tokens.every(token => groupOf(token).length); };

/** The chain button: chains the selected tokens, or, when they are chained already (its icon is the crossed chain then), unchains their whole groups. */
async function toggleChain() {
  if (selectionChained()) await unchainSelected();
  else await chainSelected();
}

/** Show the state of the chain button (the chain for tokens to chain, the crossed chain for tokens that are chained) and of the solidify button (crossed while the group is solidified). */
function paintChain() {
  const chained = selectionChained();
  paintToolIcon("scarmarkGroup", { icon: "fa-link", crossed: chained, title: T(chained ? "unchain" : "title") });
  paintToolIcon("scarmarkGroupSolidify", { icon: "fa-object-group", crossed: selected().some(token => groupOf(token).length && isMerged(token)), title: T("solidify") });
}

/** The solidify button: the group goes under its leader (the others show as small pictures on it); pressed again, they show beside it. */
async function solidifySelected() {
  const token = selectedMember();
  if (!token) return;
  const lead = leaderOf(token);
  if (!lead) return warn("SCARMARK.Solidify.needLeader");
  await (isMerged(token) ? unmergeGroup(lead) : mergeGroup(lead));
}

/** renderTokenHUD (a token of a group): an unchain button that releases only this token, and a crown button that makes it the leader (the leader before is none any more; pressed on the leader, it takes the crown away). */
function addHudButtons(hud, html) {
  const token = hud.document;
  if (!game.user.isGM || !token || !groupOf(token).length) return;
  const button = (icon, label, action) => {
    const element = Object.assign(document.createElement("button"), { type: "button", className: "control-icon", innerHTML: `<i class="fa-solid ${icon}"></i>` });
    element.dataset.tooltip = T(label);
    element.addEventListener("click", (event) => {
      event.preventDefault();
      hud.close();
      safely(action)();
    });
    return element;
  };
  (html.querySelector(".col.right") ?? html).append(button("fa-link-slash", "hudRelease", () => releaseToken(token)), button(stateIconClasses("fa-crown", isLeader(token)), "hudCrown", () => (isLeader(token) ? clearLeader(token) : setLeader(token))));
}

const KEY = "_scarmarkGroup";

/** The sprites a token shows: the chain mark in its lower left corner (every member) and, on the leader, the crown in its lower right corner (not while merged), each 45 % of the token; on a merged leader the other members as small pictures in its upper right corner, the next ones to the left. */
function wantedSprites(placeable) {
  const token = placeable.document;
  const members = groupOf(token);
  if (!members.length) return [];
  const side = Math.min(placeable.w, placeable.h) / 2;
  const mark = Math.min(placeable.w, placeable.h) * 0.45;
  const leads = isLeader(token);
  const merged = isMerged(token);
  return [
    { key: "mark", src: GROUP_MARK, size: mark, x: 0, y: placeable.h - mark },
    ...(leads && !merged ? [{ key: "leader", src: GROUP_LEADER_MARK, size: mark, x: placeable.w - mark, y: placeable.h - mark }] : []),
    ...(leads && merged ? members.filter(member => member.id !== token.id) : []).map((member, index) => ({ key: member.id, src: member.texture.src, size: side, x: placeable.w - side * (index + 1), y: 0 }))
  ];
}

/** refreshToken: bring the sprites of a token placeable in step with its group. A merged member is only a picture on its leader, so its own token is not drawn (for the GM too). */
function syncSprites(placeable) {
  const hidden = isMerged(placeable.document) && !isLeader(placeable.document);
  if (hidden) placeable.visible = false;
  if (placeable[HIDDEN] !== hidden) {
    placeable[HIDDEN] = hidden;
    placeable.renderFlags?.set({ refreshVisibility: true });
  }
  const wanted = wantedSprites(placeable);
  const sprites = placeable[KEY] ??= new Map();
  for (const [key, sprite] of sprites) {
    if (wanted.some(item => item.key === key)) continue;
    sprite.destroy();
    sprites.delete(key);
  }
  for (const { key, src, size, x, y } of wanted) {
    let sprite = sprites.get(key);
    if (!sprite) {
      sprite = new globalThis.PIXI.Sprite();
      sprite.eventMode = "none";
      placeable.addChild(sprite);
      sprites.set(key, sprite);
      foundry.canvas.loadTexture(src).then(texture => {
        if (sprite.destroyed || !texture) return;
        sprite.texture = texture;
        sprite.width = size;
        sprite.height = size;
      });
    }
    sprite.width = size;
    sprite.height = size;
    sprite.position.set(x, y);
  }
}

/** Register the hooks (called when the module loads). */
export function registerGroupUi() {
  hideTokensWhen(token => isMerged(token) && !isLeader(token));
  Hooks.on("getSceneControlButtons", controls => {
    if (!game.user.isGM) return;
    const buttons = [
      ["scarmarkGroup", "title", "fa-link", toggleChain],
      ["scarmarkGroupSolidify", "solidify", "fa-object-group", solidifySelected]
    ];
    for (const [name, title, icon, run] of buttons) {
      addTokenTool(controls, { name, title: `SCARMARK.Solidify.${title}`, icon, onChange: safely(run) });
    }
  });
  Hooks.on("refreshToken", syncSprites);
  Hooks.on("renderSceneControls", paintChain);
  Hooks.on("controlToken", paintChain);
  // A change of flags alone does not redraw a token, so the marks of every token of the scene are brought up to date by hand.
  const redraw = foundry.utils.debounce(() => canvas.tokens?.placeables.forEach(syncSprites), 50);
  Hooks.on("updateToken", (token, changes) => { if (changes.flags?.[SYSTEM_ID]) { redraw(); paintChain(); } });
  Hooks.on("deleteToken", redraw);
  Hooks.on("renderTokenHUD", addHudButtons);
}
