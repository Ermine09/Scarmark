/** The effects of a trap: real Active Effects of the trap's document, edited on the effect sheet, that do nothing there (rules/trap-actors.mjs isTrapEffect). The add-effect action of a result only names one of them (helpers/actions/effects.mjs puts a copy on the one caught), so the maker never sees an action. */
import { ACTION_KIND_EFFECT, ACTION_TARGET_SELF, EFFECT_TARGET_CHARACTER } from "../../config/index.mjs";
import { FLAGS } from "../../constants.mjs";
import { effectFlags, isEffectAction, withEffectFlag } from "../../rules/index.mjs";
import { copyLibraryEffect } from "../../helpers/effect-library.mjs";
import { warn } from "../../helpers/notify.mjs";
import { blankEffectData } from "./effects.mjs";
import { storedActions } from "./stored-actions.mjs";

/** Make a blank effect on the trap: about the character caught, and never passed to whoever carries the trap. */
async function createBlank(document) {
  const [effect] = await document.createEmbeddedDocuments("ActiveEffect", [{ ...withEffectFlag(blankEffectData(), FLAGS.effectType, EFFECT_TARGET_CHARACTER), transfer: false }]);
  return effect ?? null;
}

/** The trap's own copy of a library effect: the one it has already, else a new one; null when the library effect is gone. */
const ownCopy = async (document, uuid) => document.effects.find(effect => !effect.transfer && effectFlags(effect)[FLAGS.librarySource] === uuid) ?? await copyLibraryEffect(document, uuid);

/**
 * Add an effect to a result of a trap, with the action that puts it on the one caught: a copy of a library effect (`uuid`), or a blank one without it. Results with the same library effect share the copy.
 *
 * @param {object} blankAction a new action, its kind and trigger still to be set
 * @returns {Promise<ActiveEffect|null>} the effect, or null when there is none to add
 */
export async function addTrapEffect(document, path, slot, blankAction, uuid = "") {
  const effect = uuid ? await ownCopy(document, uuid) : await createBlank(document);
  if (!effect) return null;
  await document.update({ [path]: [...storedActions(document, path), { ...blankAction, kind: ACTION_KIND_EFFECT, when: slot, on: ACTION_TARGET_SELF, effect: effect.id }] });
  return effect;
}

/** Open the effect of an add-effect action of a trap. When the action names a library effect and may be changed, the trap gets its own copy first, in every result that names the same one. */
export async function openTrapEffect(document, path, action, editable) {
  const inLibrary = action.effect.includes(".");
  const effect = !inLibrary ? document.effects.get(action.effect) : await (editable ? ownCopy(document, action.effect) : fromUuid(action.effect));
  if (!effect) return warn("SCARMARK.Effect.libraryMissing");
  if (inLibrary && editable) await document.update({ [path]: storedActions(document, path).map(other => (isEffectAction(other) && other.effect === action.effect ? { ...other, effect: effect.id } : other)) });
  return effect.sheet.render({ force: true });
}

/** Delete an action of a trap, and its effect with it when no other action names it (not one the item gives to whoever carries it). */
export async function deleteTrapAction(document, path, index) {
  const actions = storedActions(document, path);
  const [gone] = actions.splice(index, 1);
  if (!gone) return;
  await document.update({ [path]: actions });
  const effect = isEffectAction(gone) && !actions.some(action => action.effect === gone.effect) ? document.effects.get(gone.effect) : null;
  if (effect && !effect.transfer) await document.deleteEmbeddedDocuments("ActiveEffect", [effect.id]);
}
