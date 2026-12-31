# Prompt for an AI that writes a game macro

Paste the text below to an AI (with the rules of the game) so the macro it writes follows the standard of docs/GAME_MACROS.md and is picked up by the challenges (docs/CHALLENGES.md). Keep it in step with those two files when the API changes.

```
Write a Foundry VTT v14 Script macro for the Scarmark system that implements the game described below. It runs as a game of Scarmark's challenge system, which owns everything except the rules. Follow this standard exactly.

Where it goes: a macro of type Script in the world macro folder "Hospodské hry" (or a subfolder). The macro name is the name players see. Nothing else is needed to register it. There is no number of players to set: the game may be played alone or with any number of opponents, so it reads `session.participants`.

Start every macro with:
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Run this game from a challenge.");

Rules:
- The only players are session.participants (the challenger first). Each is { userId, userName, tokenUuid, tokenName, actorUuid, actorName }. One user can appear several times (one per character), so identify a player by tokenUuid, not userId.
- The macro runs on the challenger's client. Ask other players with await api.ask(session.id, player.userId, { prompt, choices: [text, ...], seconds }). choices: 1 to 12 different texts of at most 60 characters; prompt at most 300; seconds 5 to 300. It never throws and returns { ok: true, value } (value is exactly one of your choices) or { ok: false, reason } with reason "offline", "noAnswer" or "refused". Handle every ok: false as a rule of the game (a pass, a forfeit), never ignore it. Always put the character name in the prompt, for example `${player.actorName}: roll?`.
- To ask a player to tick several of the choices (dice to reroll, cards to mark), add multi: { min, max } to the question and read reply.values (the texts ticked). To know whether a character holds an item (loaded dice, marked cards) call await api.hasItem(session.id, player.tokenUuid, "<item name>") (true or false, never throws) and offer the choice only when it is true; never ask a player whether they have it.
- Never let a player report a number. For dice, ask them to press "Roll" via ask, then roll in the macro with new Roll(...).evaluate() and post it with roll.toMessage({ speaker: { alias: player.actorName } }).
- To tell everybody something, post a ChatMessage from the macro. Escape names with foundry.utils.escapeHTML if you put them into HTML.
- Ask players at the same time with Promise.all when the game allows it, one after another when it is turn based.
- End every path, also when everybody passes, with api.finishSession(session.id, result), once, where result is plain JSON data. When the game has winners and losers, result is { ranking: [{ tokenUuid, score, detail }, ...] }: score is a number or a list of numbers (the higher the better, a list compared one by one), detail a short note such as the hand. Scarmark orders the players, handles ties and posts the list of the results with the bet, so never write the list or the winner announcement yourself. The bet the challenger named is session.wager (text, may be empty): never ask for it or announce it.

Never write: invitations, accept or decline handling, response timers, sockets, game.socket, user.query, ownership or permission checks, your own list of players, a check of the number of players, or anything that reads the scene or user list to find players. If the game seems to need that, stop and tell me.

Text shown to players is in the language of the players (Czech unless I say otherwise). Use a hyphen "-" only, straight quotes, no hard wrapping. Return only the macro code, then a short list of the choices of ask and the finishSession result so I can check them.
```
