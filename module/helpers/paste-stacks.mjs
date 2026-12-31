/** Copy and paste of tokens that are linked (riding, Solidify group): everyone linked to a copied token is pasted with it, and the links are pointed at the copies. Two steps, because the copies get their ids only when they are made: pasteToken adds the others and marks each copy with the id of its original, createToken then rewrites the links. Cut and paste is left to Foundry. GM only. */
import { SYSTEM_ID, flagPath } from "../constants.mjs";
import { CARRY_FLAGS, GROUP_FLAGS } from "../config/index.mjs";
import { ridersOf, ancestorsOf } from "./carrying.mjs";
import { groupOf } from "./group.mjs";
import { unset } from "./forced-deletion.mjs";

/** A passing flag of a pasted token: { batch, id } (the paste it came with, the token it is a copy of). */
const MARK = "pasteOf";

const flag = (token, key) => token.getFlag(SYSTEM_ID, key) ?? null;
const linked = (token) => Boolean(flag(token, CARRY_FLAGS.carrier) || flag(token, GROUP_FLAGS.id) || ridersOf(token).length);

/** Those linked to the copied tokens, directly or through others, that are not copied themselves; `anchor` is the index of the copied token that led to each. */
function companionsOf(copied) {
  const found = copied.map((token, anchor) => ({ token, anchor }));
  const seen = new Set(copied.map(token => token.id));
  // The list grows while it is walked, so the links of those found are followed too.
  for (const { token, anchor } of found) {
    for (const other of [...ancestorsOf(token), ...ridersOf(token), ...groupOf(token)]) {
      if (seen.has(other.id)) continue;
      seen.add(other.id);
      found.push({ token: other, anchor });
    }
  }
  return found.slice(copied.length);
}

/** pasteToken: add the companions to what is about to be made, each moved by the same step as the token it came with. */
function addCompanions(objects, data, { cut = false } = {}) {
  if (cut || !game.user.isGM) return;
  const copied = objects.map(object => object.document);
  if (!copied.some(linked)) return;
  const batch = foundry.utils.randomID();
  const mark = (made, token) => foundry.utils.setProperty(made, flagPath(MARK), { batch, id: token.id });
  const extra = companionsOf(copied).map(({ token, anchor }) => {
    const made = token.toObject();
    delete made._id;
    made.x = token.x + data[anchor].x - copied[anchor].x;
    made.y = token.y + data[anchor].y - copied[anchor].y;
    if (data[anchor].hidden) made.hidden = true;
    mark(made, token);
    return made;
  });
  copied.forEach((token, index) => mark(data[index], token));
  data.push(...extra);
}

/** Point the links of the tokens of one paste at each other; a group of copies is a new group. */
async function relink(scene, batch) {
  const pasted = scene.tokens.filter(token => flag(token, MARK)?.batch === batch);
  const ids = new Map(pasted.map(token => [flag(token, MARK).id, token.id]));
  const groups = new Map();
  const updates = pasted.map(token => {
    const update = { _id: token.id, ...unset(flagPath(MARK)) };
    const carrier = flag(token, CARRY_FLAGS.carrier);
    if (carrier) Object.assign(update, ids.has(carrier) ? { [flagPath(CARRY_FLAGS.carrier)]: ids.get(carrier) } : unset(flagPath(CARRY_FLAGS.carrier), flagPath(CARRY_FLAGS.mode)));
    const group = flag(token, GROUP_FLAGS.id);
    if (group) {
      if (!groups.has(group)) groups.set(group, foundry.utils.randomID());
      update[flagPath(GROUP_FLAGS.id)] = groups.get(group);
      const leader = flag(token, GROUP_FLAGS.leader);
      if (leader) Object.assign(update, ids.has(leader) ? { [flagPath(GROUP_FLAGS.leader)]: ids.get(leader) } : unset(flagPath(GROUP_FLAGS.leader), flagPath(GROUP_FLAGS.merged)));
    }
    return update;
  });
  await scene.updateEmbeddedDocuments("Token", updates, { scarmarkGroup: true, scarmarkCarry: true, animate: false });
}

/** The pastes waiting for their links. */
const waiting = new Set();

/** createToken (the client that pasted): once all tokens of a paste are made, relink them. */
function onPasted(token, options, userId) {
  const batch = userId === game.user.id ? flag(token, MARK)?.batch : null;
  if (!batch || waiting.has(batch)) return;
  waiting.add(batch);
  // After the loop that calls createToken for every token of the paste.
  Promise.resolve().then(() => {
    waiting.delete(batch);
    relink(token.parent, batch).catch(error => console.error("Scarmark | relinking pasted tokens failed", error));
  });
}

/** Register the hooks (called when the module loads). */
export function registerPasteStacks() {
  Hooks.on("pasteToken", addCompanions);
  Hooks.on("createToken", onPasted);
}
