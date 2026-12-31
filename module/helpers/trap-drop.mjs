/** Dropping an item onto the map: a trap becomes a trap actor (helpers/trap-actors.mjs), anything else a pile (helpers/piles.mjs). */
import { DROP_ITEM_TYPES } from "../config/index.mjs";
import { isDroppable, isTrapData } from "../rules/index.mjs";
import { warn, fail } from "./notify.mjs";
import { requestDrop } from "./piles.mjs";
import { giveTargetAt, offerItem } from "./giving.mjs";
import { requestSetTrap } from "./trap-actors.mjs";

/** Ask the GM to put something on the grid square of the drop: `request` is the relay call, `placed` the lang key when it worked, `refused` makes the key of a refusal from its reason, `noun` is the word for `name` in them. */
async function putOnMap(board, { x, y }, { request, payload, placed, refused, noun, name }) {
  const center = board.grid.getCenterPoint({ x, y });
  const answer = await request({ ...payload, sceneId: board.scene.id, x: center.x, y: center.y, level: board.level?.id ?? null });
  if (!answer) return;
  if (answer.ok) ui.notifications.info(game.i18n.format(placed, { [noun]: answer.name }));
  else warn(refused(answer.reason), { [noun]: name });
}

/** Put the item down on the grid square the drop point is in, as a pile (the GM does it). */
const dropItem = (item, board, point) => putOnMap(board, point, { request: requestDrop, payload: { itemUuid: item.uuid }, placed: "SCARMARK.Pile.dropped", refused: reason => `SCARMARK.Pile.refused.${reason}`, noun: "item", name: item.name });

/** Put a trap on the grid square the drop point is in (the GM does it): a carried gear item with Trap ticked loses one unit, a trap from the sidebar or a compendium is copied. */
const setTrapAt = (uuid, name, board, point) => putOnMap(board, point, { request: requestSetTrap, payload: { sourceUuid: uuid }, placed: "SCARMARK.TrapActor.placed", refused: reason => `SCARMARK.TrapActor.refused.${reason}`, noun: "trap", name });

/** Set a trap (the drop is ours: Foundry's own is stopped). */
function setTrap(uuid, name, board, data) {
  setTrapAt(uuid, name, board, data).catch(err => fail("place", "SCARMARK.TrapActor.placeFailed", err));
  return false;
}

/**
 * The dropCanvasData hook: a trap is set, any other carried object is dropped as a pile, the rest is left to Foundry. A compendium entry may be only its index entry here (foundry/documents.mjs).
 *
 * @param {Canvas} board the canvas
 * @param {{type?: string, uuid?: string, x: number, y: number}} data the drag data with the drop point in canvas coordinates
 * @returns {false|undefined}
 */
export function onCanvasDrop(board, data) {
  if (!data?.uuid || !["Actor", "Item"].includes(data.type)) return undefined;
  const document = fromUuidSync(data.uuid);
  if (!document) return undefined;
  const carried = document.parent?.documentName === "Actor";
  // Something from the sidebar or a compendium is the GM's to put on the map; for anybody else Foundry's own drop applies.
  if (!carried && !game.user.isGM) return undefined;
  // A carried item dropped on the token of a character somebody else owns is offered to them, not put on the ground.
  const receiver = carried && data.type === "Item" ? giveTargetAt(document, board, data) : null;
  if (receiver) {
    offerItem(document, receiver.actor, receiver).catch(err => fail("give", "SCARMARK.Give.failed", err));
    return false;
  }
  if (isTrapData(data.type, document)) return setTrap(data.uuid, document.name, board, data);
  if (data.type !== "Item" || !isDroppable(document, DROP_ITEM_TYPES)) return undefined;
  dropItem(document, board, data).catch(err => fail("drop", "SCARMARK.Pile.dropFailed", err));
  return false;
}
