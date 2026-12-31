/** One name, one library effect: an effect is not created in, or renamed to a name already in, an effect compendium (helpers/effect-names.mjs). The check runs on the client that writes, before the write. */
import { warn } from "../helpers/notify.mjs";
import { libraryEffectsNamed } from "../helpers/effect-names.mjs";

/** The compendium an effect write goes to: the pack of the document, or the pack the creation names. */
const packOf = (effect, options) => effect.pack ?? options?.pack ?? null;

/** Refuse when another library effect has the name (false stops the write). */
function refuseTaken(name, except) {
  const taken = libraryEffectsNamed(name, except)[0];
  if (!taken) return true;
  warn("SCARMARK.Compendium.nameTaken", { name, pack: taken.pack.metadata.label });
  return false;
}

/** Register the hooks (called when the module loads). */
export function registerEffectNames() {
  Hooks.on("preCreateActiveEffect", (effect, data, options) => (packOf(effect, options) ? refuseTaken(data.name ?? effect.name, "") : true));
  Hooks.on("preUpdateActiveEffect", (effect, changes, options) => (packOf(effect, options) && "name" in changes ? refuseTaken(changes.name, effect.uuid) : true));
}
