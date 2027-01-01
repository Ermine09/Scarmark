/** Challenges to a game, the dice button: a button among the token controls of the scene, next to the paw of the climbing (the rest is helpers/challenges.mjs: the dialogs, the invitations, the game). */
import { CHALLENGE_ACTOR_TYPES } from "../config/index.mjs";
import { inviteGroups } from "../rules/index.mjs";
import { challengeToGame, resumeSessions } from "../helpers/challenges.mjs";
import { fail, warn } from "../helpers/notify.mjs";
import { addTokenTool } from "../helpers/token-tools.mjs";
import { registerWheel } from "../helpers/wheel.mjs";

const playable = (token) => CHALLENGE_ACTOR_TYPES.includes(token?.actor?.type);
const ownerOf = (user) => ({ id: user.id, name: user.name, active: user.active });

/** A token as the rules read it: its owners are the players that own it; a token no player owns (an NPC) belongs to the GM (the active one, else any), who is invited like a player. A GM owns everything, so a GM never counts as an owner of a token a player owns. */
function candidateOf(token) {
  const players = game.users.filter(user => !user.isGM && token.actor.testUserPermission(user, "OWNER"));
  const gm = game.users.activeGM ?? game.users.find(user => user.isGM);
  return { uuid: token.uuid, name: token.name, actorUuid: token.actor.uuid, actorName: token.actor.name, owners: (players.length ? players : [gm]).filter(Boolean).map(ownerOf) };
}

/** The challenger's tokens on this scene: every selected token the user owns, all of which play (the first is the challenger of the session). With none selected a player challenges with their own character; a GM has to select the NPCs that play. */
function initiatorTokens() {
  const tokens = canvas.tokens?.placeables ?? [];
  const picked = tokens.filter(token => token.controlled && playable(token) && token.actor.isOwner).map(token => token.document);
  if (picked.length || game.user.isGM) return picked;
  const character = game.user.character;
  const own = character ? tokens.find(token => token.actor?.id === character.id) : null;
  return own ? [own.document] : [];
}

/** The button: the tokens of the scene that can be challenged are put to the player in the dialogs of the challenge. */
function begin() {
  const challengers = initiatorTokens();
  if (!challengers.length) return warn("SCARMARK.Challenge.needCharacter");
  const onScene = (canvas.tokens?.placeables ?? []).filter(token => playable(token) && (game.user.isGM || !token.document.hidden));
  const groups = inviteGroups({ initiator: { userId: game.user.id, tokenUuids: challengers.map(token => token.uuid) }, tokens: onScene.map(token => candidateOf(token.document)) });
  challengeToGame({ initiatorTokens: challengers, groups }).catch(error => fail("challenge", "SCARMARK.Challenge.failed", error));
}

/** Resume interrupted sessions at ready. */
async function resumeAtReady() {
  try {
    await resumeSessions();
  } catch (error) {
    console.error("Scarmark | failed to resume challenge sessions", error);
  }
}

/** Register the button (when the module loads). */
export function registerChallenges() {
  registerWheel();
  Hooks.once("ready", resumeAtReady);
  Hooks.on("getSceneControlButtons", controls => addTokenTool(controls, { name: "smChallenge", title: "SCARMARK.Challenge.menu", icon: "fa-dice", order: 91, onChange: begin }));
}

