/** Challenges to a game (helpers/challenges.mjs): the folder the games are found in, the time to answer and the number of players. Pure data. */

/** The world macro folder the games are found in until the world setting names another one; the macros in it and its subfolders are the games. */
export const CHALLENGE_FOLDER = "Hospodské hry";

/** The actor types that can take part in a game: the characters of the players and the GM's creatures, NPCs and animals (never a container or a trap). */
export const CHALLENGE_ACTOR_TYPES = ["character", "creature", "npc", "animal"];

/** The time an invited player has to answer, in seconds: what the world setting starts at and the least and the most it can be. */
export const CHALLENGE_RESPONSE = { initial: 60, min: 10, max: 300 };

/** The time a game gives a player to answer a question of `ask`, in seconds. */
export const CHALLENGE_ASK = { initial: 60, min: 5, max: 300, maxChoices: 12, maxPrompt: 300, maxChoice: 60, maxNote: 120, maxStake: 1000000, maxOdds: 1000, maxStakeItems: 20 };

/** The states of a challenge session: inviting (the answers are awaited), running (the game macro runs), then finished (the game said so), cancelled (too few players) or failed (the macro threw). */
export const CHALLENGE_STATUS = { inviting: "inviting", running: "running", finished: "finished", cancelled: "cancelled", failed: "failed" };

/** What an invitation came to. */
export const CHALLENGE_REPLY = { accepted: "accepted", declined: "declined", expired: "expired" };

/** The finished sessions a client keeps to be looked up before the oldest are forgotten. */
export const CHALLENGE_KEEP_ENDED = 20;

/** The longest text that says what a game is played for (shown to the invited players and in the results) and the longest note a game may put beside a place of the results. */
export const CHALLENGE_TEXT = { maxWager: 100, maxDetail: 120 };

/** How long, in milliseconds, a game waits for a player's client to say whether the character holds an item. */
export const CHALLENGE_HAS_WAIT_MS = 10_000;

/** The shot of the game Sejmi elfa a game asks a player for (helpers/challenges.mjs aim): the most skills to pick from, the largest picture, the highest points counted so far, and the seconds the result of a shot stays in front of the player. */
export const CHALLENGE_AIM = { maxSkills: 6, maxSize: 10000, maxTally: 1000000, resultSeconds: { initial: 30, min: 5, max: 120 } };

/** The state a game saves (saveState): the JSON is capped at this many characters. */
export const CHALLENGE_STATE_MAX_SIZE = 100000;

/** How long a client lets a game it accepted ask it things, and keeps the pledges of its players, in milliseconds. */
export const CHALLENGE_ACCEPTED_MS = 6 * 60 * 60 * 1000;

/** The games the system ships (scripts/games/<file>.js): the system makes them as macros in the games folder and keeps them up to date (foundry/game-macros.mjs). `bet` is "free" for a game in which every player bets what they like (Poháry Štěstěny); the others are played for honor, money or items as the challenger picks. `name` is what players see in the list; `bet` is "free" for a game in which every player bets what they like (Poháry Štěstěny) and "ante" (the default) for a game with one bet the challenger sets. */
export const CHALLENGE_GAME_FILES = [
  { file: "pohar-stestene", name: "Poháry Štěstěny", bet: "free", was: ["Pohár štěstěny"] },
  { file: "oko-bere", name: "Oko bere" },
  { file: "kostkovy-poker", name: "Kostkový poker" },
  { file: "pet-prstu", name: "Pět prstů" },
  { file: "panna-a-orel", name: "Panna a orel" },
  { file: "sejmi-elfa", name: "Sejmi elfa" },
  { file: "kolo-stesteny", name: "Kolo Štěstěny", bet: "free" }
];

/** What is added to the name of the games folder for the folder that keeps the macros the system replaced, and to the name of such a macro. */
export const CHALLENGE_BACKUP = { folder: " (zálohy)", macro: " (stará)" };
