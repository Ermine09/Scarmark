/**
 * Solidify group (GM tool): tokens chained together; the leader moves the group, and with no leader the group cannot move. A token of the group is made its leader (crowned): only the leader can be moved by hand, so only its player has the moving right. A group can also be merged into its leader: the others sit on it, not drawn (they show as small pictures on the leader), and follow it. One member can be released, and its player has the token back. The link is flags on the tokens of a scene (config/group.mjs GROUP_FLAGS); the GM's client does every change.
 */
import { flagPath, SYSTEM_ID } from "../constants.mjs";
import { GROUP_FLAGS } from "../config/index.mjs";
import { followMoves } from "../rules/index.mjs";
import { warn } from "./notify.mjs";
import { isActiveGM } from "./gm-relay.mjs";
import { unset } from "./forced-deletion.mjs";

const LEADER = flagPath(GROUP_FLAGS.leader);
const MERGED = flagPath(GROUP_FLAGS.merged);
const unflag = (...keys) => unset(...keys.map(flagPath));
const dropMerge = () => unflag(GROUP_FLAGS.merged);
const dropLeader = () => unflag(GROUP_FLAGS.leader, GROUP_FLAGS.merged);
const dropGroup = () => unflag(GROUP_FLAGS.id, GROUP_FLAGS.leader, GROUP_FLAGS.merged);
const flag = (token, key) => token.getFlag(SYSTEM_ID, key) ?? null;

/** The members of the group of a token (empty when it is in none). */
export function groupOf(token) {
  const id = flag(token, GROUP_FLAGS.id);
  return id ? token.parent.tokens.filter(other => flag(other, GROUP_FLAGS.id) === id) : [];
}

/** The id of the leader of the group of a token, read from any member (every member carries it, but one that missed the change does not hide it), or null. */
const leaderIdOf = (token) => groupOf(token).map(member => flag(member, GROUP_FLAGS.leader)).find(Boolean) ?? null;

/** The leader token of a group, or null (a group without a leader cannot be moved). */
export const leaderOf = (token) => token.parent.tokens.get(leaderIdOf(token)) ?? null;

/** Whether a token is the leader of its group. */
export const isLeader = (token) => leaderIdOf(token) === token.id;

/** Whether the group of a token is merged into its leader (the others sit on it and are not drawn). */
export const isMerged = (token) => flag(token, GROUP_FLAGS.merged) === true;

/** The place beside a token where a released one stands: `slot` steps to the right. */
const beside = (token, slot) => ({ x: token.x + (slot + 1) * token.width * token.parent.grid.size, y: token.y });

/** The changes of the group itself: `scarmarkGroup` marks them, so they are not taken for a move of their own; they do not animate unless the options say so. */
const apply = (scene, updates, options = { animate: false }) => scene.updateEmbeddedDocuments("Token", updates, { scarmarkGroup: true, ...options });

/** The same change (or `changes(member)`) on every member of the group of a token. */
const updateAll = (token, changes) => apply(token.parent, groupOf(token).map(member => ({ _id: member.id, ...(typeof changes === "function" ? changes(member) : changes) })));

/** The members of a group shown again beside an anchor token; `extra` is what else changes on them. */
function spread(members, anchor, extra = {}) {
  let slot = 0;
  return members.filter(member => member.id !== anchor.id).map(member => ({ _id: member.id, ...extra, hidden: false, ...beside(anchor, slot++) }));
}

/** Take flags (`clear`) off every member of the group of a token; the members of a merged group show beside the leader. */
async function clearGroup(token, clear) {
  const lead = isMerged(token) ? leaderOf(token) : null;
  if (!lead) return updateAll(token, clear);
  await apply(token.parent, [{ _id: lead.id, ...clear }, ...spread(groupOf(token), lead, clear)]);
}

/** Chain tokens of one scene together (a token that was in a group leaves it first). */
export async function lockTokens(tokens) {
  for (const token of tokens) if (flag(token, GROUP_FLAGS.id)) await releaseToken(token);
  const id = foundry.utils.randomID();
  await apply(tokens[0].parent, tokens.map(token => ({ _id: token.id, [flagPath(GROUP_FLAGS.id)]: id })));
}

/** Unchain the whole group of a token: nobody is in it any more. */
export const dissolveGroup = (token) => clearGroup(token, dropGroup());

/** Show the members of a merged group beside its leader again; the group stays chained, with the same leader. */
export const unmergeGroup = (leader) => clearGroup(leader, dropMerge());

/** Take the leadership from a token: the group has no leader, so it cannot be moved. A merged group shows its members beside the token. */
export const clearLeader = (token) => clearGroup(token, dropLeader());

/** Make a token the leader of its group: only it can be moved by hand (a group without a leader cannot be moved). A merged group is merged into the new leader. */
export const setLeader = (token) => (isMerged(token) ? mergeGroup(token) : updateAll(token, { [LEADER]: token.id }));

/** Merge the group into a token (it leads): the others go to its place and follow it. They are not set hidden (a hidden token gives its player no vision); their tokens are not drawn on any client instead (group-ui.mjs syncSprites), so each player still sees what their own token sees. */
export const mergeGroup = (leader) => updateAll(leader, member => ({ [LEADER]: leader.id, [MERGED]: true, hidden: false, ...(member.id === leader.id ? {} : { x: leader.x, y: leader.y }) }));

/** Release one member: its flags go and its player has it back (shown beside the leader when the group was merged). The others stay together, unless fewer than two are left; then the group ends. When the leader goes, the rest show beside it and stay chained, without a leader. */
export async function releaseToken(token) {
  const lead = leaderOf(token);
  const merged = isMerged(token);
  const leaves = lead?.id === token.id;
  const anchor = leaves ? token : lead;
  const rest = groupOf(token).filter(member => member.id !== token.id);
  const ends = rest.length < 2;
  const state = ends ? dropGroup() : leaves ? dropLeader() : {};
  let slot = 0;
  const shown = () => ({ hidden: false, ...beside(anchor, slot++) });
  const updates = [{ _id: token.id, ...dropGroup(), ...(merged && !leaves ? shown() : {}) }];
  for (const member of rest) updates.push({ _id: member.id, ...state, ...(merged && (ends || leaves) && member.id !== anchor.id ? shown() : {}) });
  await apply(token.parent, updates);
}

// ---------- Hooks ----------

/** preMoveToken: a token of a group is moved by hand only when it is the leader (false refuses), and the user is told why. A move of carrying (a rider following its carrier or getting down) is not by hand. */
function refuseMember(token, movement, operation) {
  if (operation?.scarmarkGroup || operation?.scarmarkCarry || !flag(token, GROUP_FLAGS.id)) return true;
  if (isLeader(token)) return true;
  if (!game.user.isGM) warn(leaderIdOf(token) ? "SCARMARK.Solidify.followsLeader" : "SCARMARK.Solidify.noLeader", { name: token.name });
  return false;
}

/** moveToken (every client; the GM's does the work): the group of a token that moved moves with it, to the same step or, when merged, to the place of the leader. A follower goes through walls. */
function followMember(token, movement, operation) {
  if (operation?.scarmarkGroup || !isActiveGM()) return;
  const moves = followMoves(groupOf(token), token.id, movement.origin, movement.destination, isMerged(token));
  if (moves.length) apply(token.parent, moves, { constrainOptions: { ignoreWalls: true, ignoreCost: true } });
}

/** deleteToken (the GM's client): a deleted leader frees the others (the hidden ones show beside its place). */
function freeAfterDelete(token) {
  if (!isActiveGM() || flag(token, GROUP_FLAGS.leader) !== token.id) return;
  const rest = groupOf(token).filter(member => member.id !== token.id);
  apply(token.parent, isMerged(token) ? spread(rest, token, dropLeader()) : rest.map(member => ({ _id: member.id, ...dropLeader() })));
}

/** Register the hooks (called when the module loads). */
export function registerGroups() {
  Hooks.on("preMoveToken", refuseMember);
  Hooks.on("moveToken", followMember);
  Hooks.on("deleteToken", freeAfterDelete);
}
