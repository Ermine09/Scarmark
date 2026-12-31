/** Hooks of injuries: a new wound is stamped with its time and starts its healing clock, an edited one keeps its days and Wound Level in step, and a change of the world time heals. */
import { fullHealDays, hasSides, locationKey, placeRename, woundEdit } from "../rules/index.mjs";
import { placeText } from "../helpers/wound-place.mjs";
import { MAX_WOUND_LEVEL } from "../config/index.mjs";
import { currentWorldTime } from "../helpers/world-time.mjs";
import { sweepHealing } from "../helpers/healing.mjs";
import { sweepBleeding } from "../helpers/bleeding.mjs";

/** The kinds of injury that are not a wound of the body: they start at Wound Level 0 (no Újma), and the author may raise it. */
const NO_WOUND_CAUSES = ["poison", "disease"];

/** preCreateItem: a poison or disease made without a Wound Level of its own starts at 0 (before startHealing reads the level). */
function startPoisonAtZero(item, data) {
  if (item.type !== "injury" || !NO_WOUND_CAUSES.includes(item.system?.aspect) || data?.system?.woundLevel !== undefined) return;
  item.updateSource({ "system.woundLevel": 0 });
}

/** preUpdateItem: picking poison or disease on a wound that still has the default level 1 sets it to 0, unless the same edit sets a level. */
function zeroOnPickingPoison(item, changes) {
  if (item.type !== "injury") return;
  const change = foundry.utils.expandObject(changes).system;
  if (!change || !NO_WOUND_CAUSES.includes(change.aspect) || "woundLevel" in change || item.system.woundLevel !== 1) return;
  foundry.utils.setProperty(changes, "system.woundLevel", 0);
}

/** Whether the item is a wound on a character: wounds in the Items sidebar and in compendiums have no clock. */
const isCarriedWound = (item) => item.type === "injury" && item.parent?.documentName === "Actor" && !item.pack && !item.parent.pack;

/** preCreateItem: a wound put on a character is stamped with the time it was made, and gets the days of its level and starts counting now. */
function startHealing(item) {
  if (!isCarriedWound(item)) return;
  if (item.system?.woundedAt == null) item.updateSource({ "system.woundedAt": currentWorldTime() });
  const level = item.system?.woundLevel ?? 0;
  if (level <= 0) return;
  item.updateSource({
    "system.healDays": item.system.healDays ?? fullHealDays(level),
    "system.healStamp": currentWorldTime(),
    ...(level >= MAX_WOUND_LEVEL ? { "system.devastating": true } : {})
  });
}

/** preUpdateItem: whatever else an edit of a wound changes (rules/healing.mjs woundEdit). */
function settleWoundEdit(item, changes, options) {
  if (!isCarriedWound(item) || options?.scarmarkHealing) return;
  const change = foundry.utils.expandObject(changes).system;
  if (!change) return;
  for (const [key, value] of Object.entries(woundEdit(item.system, change, currentWorldTime()))) foundry.utils.setProperty(changes, `system.${key}`, value);
}

/** preUpdateItem: a wound whose location or side was picked is named after it, unless its name was written by hand; a location without sides loses the side. */
function nameWoundByPlace(item, changes) {
  if (item.type !== "injury") return;
  const change = foundry.utils.expandObject(changes).system;
  if (!change || (!("bodyPart" in change) && !("side" in change))) return;
  const part = locationKey("bodyPart" in change ? change.bodyPart : item.system.bodyPart);
  const side = hasSides(part) ? ("side" in change ? change.side : item.system.side) : "";
  if (!hasSides(part) && item.system.side) foundry.utils.setProperty(changes, "system.side", "");
  if ("name" in changes) return;
  const rename = placeRename(item.name, placeText(item.system.bodyPart, item.system.side), placeText(part, side), [game.i18n.localize("SCARMARK.Injury.new")]);
  if (rename) changes.name = rename;
}

/** Hook the wound rules into the items and the world time (called when the module loads). */
export function registerInjuryHooks() {
  Hooks.on("preCreateItem", startPoisonAtZero);
  Hooks.on("preCreateItem", startHealing);
  Hooks.on("preUpdateItem", zeroOnPickingPoison);
  Hooks.on("preUpdateItem", settleWoundEdit);
  Hooks.on("preUpdateItem", nameWoundByPlace);
  // Debounced so several changes of the time in a row are one pass.
  let sweep = null;
  Hooks.on("updateWorldTime", () => {
    sweep ??= foundry.utils.debounce(() => sweepHealing().then(sweepBleeding).catch(error => console.error("Scarmark | healing and bleeding by time failed", error)), 300);
    sweep();
  });
}
