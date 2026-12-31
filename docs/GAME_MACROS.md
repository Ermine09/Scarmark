# Writing a game macro

How to add a game to the challenges ([CHALLENGES.md](CHALLENGES.md): the player view, the games shipped, decisions). Scarmark does everything around the game: the invitations, the answers, the time limit, who plays, the session. Your macro is only the rules of the game. If you catch yourself writing an invitation, a timer, a socket or a check of who owns a character, stop: it belongs to Scarmark. The same API from other macros: [MACRO_API.md](MACRO_API.md).

## AI prompt (copy and paste)

Paste this to an AI together with the rules of the game; the macro it writes then follows the standard below. Keep it in step with this file when the API changes.

```
Write a Foundry VTT v14 Script macro for the Scarmark system that implements the game described below. It runs as a game of Scarmark's challenge system, which owns everything except the rules. Follow this standard exactly.

Where it goes: a macro of type Script in the world macro folder "Hospodské hry" (or a subfolder). The macro name is the name players see. Nothing else is needed to register it. There is no number of players to set: the game may be played alone or with any number of opponents, so it reads `session.participants`.

Start every macro with:
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Run this game from a challenge.");

The game survives a reload (section 3a): keep all state in one plain object, `const state = session.state ?? { <initial> }`, save it with `api.saveState` after every step, save every random result before showing it, and on `scope.resumed` go on from `state` (never stake or pay twice).

Rules:
- The only players are session.participants (the challenger first). Each is { userId, userName, tokenUuid, tokenName, actorUuid, actorName }. One user can appear several times (one per character), so identify a player by tokenUuid, not userId.
- The macro runs on the challenger's client. Ask other players with await api.ask(session.id, player.userId, { prompt, choices: [text, ...], seconds }). choices: 1 to 12 different texts of at most 60 characters; prompt at most 300; seconds 5 to 300. It never throws and returns { ok: true, value } (value is exactly one of your choices) or { ok: false, reason } with reason "offline", "noAnswer" or "refused". Handle every ok: false as a rule of the game (a pass, a forfeit), never ignore it. Always put the character name in the prompt, for example `${player.actorName}: roll?`.
- To ask a player to tick several of the choices (dice to reroll, cards to mark), add multi: { min, max } to the question and read reply.values (the texts ticked). To know whether a character holds an item (loaded dice, marked cards) call await api.hasItem(session.id, player.tokenUuid, "<item name>") (true or false, never throws) and offer the choice only when it is true; never ask a player whether they have it.
- Never let a player report a number. For dice, ask them to press "Roll" via ask, then roll in the macro with new Roll(...).evaluate() and post it with roll.toMessage({ speaker: { alias: player.actorName } }).
- To tell everybody something, post a ChatMessage from the macro. Escape names with foundry.utils.escapeHTML if you put them into HTML.
- Games are played in rounds in which everybody decides at once: use await api.round(session.id, { prompt, choices, seconds }) (add per: { [tokenUuid]: { prompt, choices } } for a question of one player's own, skip: [tokenUuid] to leave players out of one round; read round.results: [{ tokenUuid, status: "answered"/"withdrawn"/"timeout", value }]). A player who picks the added "Přestat hrát" is out of the game. Do not write turn-based games.
- What is staked is the system's: at the start of a game of two or more players call const pot = await api.stake(session.id, { prompt, seconds: 300 }), at the end await api.payPot(session.id, pot.entries, ranking). Never move money or items yourself.
- After the results call await api.showResults(session.id, ranking) and ask everybody at once whether to play again (a round with "Hrát znovu"); finish the session when nobody is left.
- End every path, also when everybody passes, with api.finishSession(session.id, result), once, where result is plain JSON data. When the game has winners and losers, result is { ranking: [{ tokenUuid, score, detail }, ...] }: score is a number or a list of numbers (the higher the better, a list compared one by one), detail a short note such as the hand. Scarmark orders the players, handles ties and posts the list of the results with the bet, so never write the list or the winner announcement yourself. The bet the challenger named is session.wager (text, may be empty): never ask for it or announce it.

Never write: invitations, accept or decline handling, response timers, sockets, game.socket, user.query, ownership or permission checks, your own list of players, a check of the number of players, or anything that reads the scene or user list to find players. If the game seems to need that, stop and tell me.

Text shown to players is in the language of the players (Czech unless I say otherwise). Use a hyphen "-" only, straight quotes, no hard wrapping. Return only the macro code, then a short list of the choices of ask and the finishSession result so I can check them.
```

## 1. Make the macro

1. In Foundry open the Macro Directory (world macros). Make the folder `Hospodské hry` if it is not there (the name is the setting "Challenge games folder"). Folders inside it are fine, so games can be grouped.
2. Create a macro of type **Script** in that folder. The name of the macro is the name players see in the list of games.
3. Done: no registration. Delete or move the macro out of the folder and the game is gone. Only Script macros the player can run are offered; a Chat macro is ignored.

## 2. The number of players

There is nothing to set: a game is played by the challenger alone or with as many opponents as accepted. A game that needs more than one player reads `session.participants` and ends the session when there are too few. For games played in rounds use `api.round` ([CHALLENGES.md](CHALLENGES.md)): it asks everybody at once and closes the round only when all answered, withdrew or ran out of time.

## 3. The shape of every game macro

```js
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Run this game from a challenge.");

const players = session.participants;   // the challenger first, then the players that accepted

// ... the rules of the game ...

api.finishSession(session.id, { /* the result: plain data */ });
```

What you get:

- `scope.sessionId`: the id of the session. `scope.actor` and `scope.token`: the challenger's character and token.
- `getSession` returns a copy. Changing it changes nothing. Read it again if you want fresh data.
- Each player: `{ userId, userName, tokenUuid, tokenName, actorUuid, actorName }`. These are the only players (a user that plays several characters is listed once for each, with the same `userId`: name the character in the prompt of `ask`, as in `${p.actorName}: roll?`). Never build your own list from the scene or the user list.
- The macro runs on the **challenger's client**. Players you ask are on theirs.
- To rank the players (almost every game does), end with `finishSession(session.id, { ranking: [{ tokenUuid, score, detail }, ...] })`: Scarmark orders by `score`, handles ties and posts the list (see CHALLENGES.md, "The results"). Do not write the list yourself.
- What the game is played for is `session.play` ("honor", "money", "items"; empty for Poháry Štěstěny, whose players bet freely) and `session.wager` (the same in words). A game calls `api.stake` and `api.payPot` and does not need to know which: the system asks the stake in the way picked and pays it (the winner of an items game takes the items the others lost).
- Always end with `finishSession` (once, with plain JSON data; return value is whether it ended now). A game that never finishes leaves the session "running" until a reload. If your macro throws, Scarmark marks the session failed and tells the challenger.


## 3a. Resume after a reload: `saveState` and `scope.resumed`

The session survives a reload of the challenger's client: at the next start a dialog asks Continue or End, and Continue runs the macro again with `scope.resumed = true`. The macro starts from the top, so everything it needs to go on must be in one plain object that it saves with `api.saveState` and reads back from `session.state`. The shipped games (scripts/games/) all follow this; oko-bere.js and kostkovy-poker.js are the models.

```js
const save = () => api.saveState(session.id, state);
const state = session.state ?? { players: session.participants.map(p => p.tokenUuid), hand: null };
if (scope.resumed) await say(TITLE, `${TITLE} pokračuje.`);

while (state.players.length >= 2) {
  if (!state.hand) {                       // a new game: stake, deal, roll - and save before anybody sees it
    state.hand = { stake: (await api.stake(session.id, { prompt: "Kolik vložíš?", seconds: 300 })).entries, deck: newDeck(), paid: false };
    await save();
  }
  // ... rounds: each step changes state.hand, then save() ...
  if (!state.hand.paid) {                  // saved before paying: a reload during the payment never pays twice
    state.hand.paid = true;
    await save();
    await api.showResults(session.id, ranking);
    await api.payPot(session.id, state.hand.stake, ranking);
  }
  state.hand = null;
  await save();
}
```

- Save every random result (dice, a coin, a shuffled deck, the card a player would draw) in `state` before it is shown or posted, then show it from `state`: a reload must not redo a roll. A `Roll` is kept as `roll.toJSON()` and shown with `Roll.fromData(data).toMessage(...)`.
- Chat lines that follow a roll go through a queue in `state` that is emptied one message at a time (`flush` in kostkovy-poker.js): after a reload at most one line is posted twice. Anything that changes a document is taken off the queue before it is done, so it never happens twice.
- Ask again what was not answered: a question open at the reload is asked again (the answer was lost with the challenger's client).
- `saveState` keeps plain JSON data only, at most `CHALLENGE_STATE_MAX_SIZE` (config/challenges.mjs) characters, and returns whether it saved; a refused state changes nothing.

## 4. Talking to the other players: `ask`

`ask(sessionId, userId, { prompt, choices, seconds })` shows one player a dialog with a countdown and returns their pick.

```js
const reply = await api.ask(session.id, player.userId, { prompt: "Raise the bet?", choices: ["Raise", "Hold"], seconds: 30 });
if (!reply.ok) { /* reply.reason: "offline", "noAnswer" (no answer in time) or "refused" (bad call) */ }
else reply.value;   // exactly one of your choices
```

Rules of `ask`:

- `choices`: 1 to 12 different texts, each up to 60 characters; `prompt` up to 300; `seconds` 5 to 300 (default 60).
- It never throws. Always handle `ok: false`; the usual answer to "no answer" is that the player passes or loses the turn, a decision that is yours because it is a rule of your game.
- Players and the challenger are asked the same way (the challenger gets the dialog on their own client).
- Ticking several of the choices: add `multi: { min, max }` and read `reply.values` (the texts ticked, in the order of the choices). Scarmark checks the count.
- Whether a character holds an item (loaded dice, marked cards): `await api.hasItem(session.id, player.tokenUuid, "Cinknuté kostky")`; offer the choice only when it is true. Never ask the player whether they have it.
- Several players at once: `await Promise.all(players.map(p => api.ask(...)))`. Games are played in rounds, not in turns: a start where everybody answers at once, then `api.round` for each round (see CHALLENGES.md); a player who is out of this round only goes in `skip`.
- Prompt and choice texts are shown to players as text. The texts are in your macro, so write them in the language of your players.

### Dice

Do not let a player report a roll. Ask them to press a button, then roll yourself on the challenger's client, which nobody else controls:

```js
const go = await api.ask(session.id, p.userId, { prompt: `${p.actorName}, roll your dice.`, choices: ["Roll"] });
if (!go.ok) continue;
const roll = await new Roll("2d6").evaluate();
await roll.toMessage({ speaker: { alias: p.actorName }, flavor: "Kostky" });
```

### Telling everybody

Post a chat message from the macro: `await ChatMessage.create({ content: "<p>...</p>" })`. Escape player-supplied names or text if you put them in HTML. There is no other broadcast, and none is needed.

## 5. An example: high roll wins

Everybody decides at once, in a round (`api.round`); the macro rolls for the players that answered, so the dice are the macro's.

```js
const api = game.scarmark.challenges;
const session = api.getSession(scope.sessionId);
if (!session) return ui.notifications.error("Run this game from a challenge.");

const round = await api.round(session.id, { prompt: "Roll 2d6?", choices: ["Roll"], seconds: 30 });
if (!round.ok) return api.finishSession(session.id, {});
const ranking = [];
for (const entry of round.results) {
  const player = session.participants.find(candidate => candidate.tokenUuid === entry.tokenUuid);
  if (!player) continue;
  let total = 0;   // a player that does not answer, or gives up, rolls nothing
  if (entry.status === "answered") {
    const roll = await new Roll("2d6").evaluate();
    await roll.toMessage({ speaker: { alias: player.actorName }, flavor: "High roll" });
    total = roll.total;
  }
  ranking.push({ tokenUuid: player.tokenUuid, score: total, detail: String(total) });
}

api.finishSession(session.id, { ranking });
```

It is a complete game. The games of the system (`scripts/games/`) are built the same way: a start, then rounds of everybody at once, `api.showResults` and a round "Hrát znovu" after each game (a game that goes in turns is not written).

## 6. Checklist

- The macro is a Script in the games folder, and its name is what players should read.
- It reads its players only from `getSession(scope.sessionId).participants`.
- It does not invite, wait for acceptance, count the response time, open sockets, call `user.query` or check ownership.
- Every `ask` result is checked for `ok`.
- It ends with `finishSession` on every path, with a `ranking` when the game has winners and losers (not a list of its own in the chat), also when everybody passes.
- It saves its state after every step (`saveState`, section 3a) and goes on from `session.state` when `scope.resumed` is set.
- Anything that depends on the other clients is tried with two connected clients; the Node tests cannot play a game.

## 7. If the macro goes into the repository

A game that ships with the system goes in `scripts/games/` and in `CHALLENGE_GAME_FILES` (config/challenges.mjs; `bet` is "free" for a game with free bets per player, none (= "ante") for the others). The shipped game's bet kind comes from there (`betKindOf` in helpers/challenges.mjs), not from the macro's own flag, and the GM start rewrites a stale flag; a macro made by hand carries its own flag `betKind`, default "ante": the system makes it as a macro of the games folder ([CHALLENGES.md](CHALLENGES.md)); `tests/scripts.test.mjs` checks that it compiles.

Any other macro stored in `scripts/macros/` (not one a GM makes in a world) is checked by `tests/lang.test.mjs` and `tests/macro-compat.test.mjs`: text a player reads must be a lang key, and the macro must begin with the `game.i18n.has(...)` guard (docs/AGENTS.md, Rules).

Add its documentation here and in CHALLENGES.md in the same change.

## Bets with money and items

The same input in every game. At the start of a game of two or more players: `const pot = await api.stake(session.id, { prompt, seconds: 300 })` (everybody at once; take the `entries`, and drop the players whose `status` is "withdrawn"). When the game is over: `await api.payPot(session.id, pot.entries, ranking)` before `showResults`. A game that bets against a table (Poháry Štěstěny) asks a `stakes` question in a round (the dialog is templates/dialogs/betting.hbs) and settles each player with `api.settle`. See CHALLENGES.md.

## API reference

### game.scarmark.challenges

- `listGames()`: the games the user can run now: `{ macroUuid, name, bet }`, by name; `bet` is "free" (Poháry Štěstěny: every player bets what they like) or "ante" (one thing the challenger says the game is played for)
- `getSession(id)`: a data-only copy of a session of this client, or `null`. A change to the copy changes nothing
- `saveState(id, state)`: keeps the plain-data `state` of the game with the session (also across a reload, see section 3a); `getSession(id).state` gives it back. Refuses data that is not plain or longer than `CHALLENGE_STATE_MAX_SIZE` characters of JSON; returns whether it saved
- `finishSession(id, result)`: the game says it is finished; `result` must be plain data (JSON). Returns whether the session ended now: only a running session ends, once
- `round(id, { prompt, choices, seconds, multi, row, groups, stakes, per, skip })`: one round for everybody still in the game.
  - Every player is asked at once (a "Přestat hrát" choice is added to a single question, at most 11 choices of your own; a player who picks it is out of the game: the others go on, and a game that was running counts it as giving up).
  - `per: { [tokenUuid]: { prompt, choices, ... } }` changes the question for one player (their own hand, their own dice: with `multi` and `row` a player ticks dice and the result has `values` and `indexes`), `skip: [tokenUuid]` leaves players out of this round only (those who already stand, bust or lost).
  - The round is over only when each player answered, withdrew or ran out of time; a call while a round is open is refused (`reason: "busy"`), as is a round with any bad question.
  - Returns `{ ok, round, results: [{ userId, tokenUuid, status: "answered"/"withdrawn"/"timeout", value }], remaining }`.
  - A withdrawn player is out of the later rounds.
  - The chat card of the session ("Round 1", "Round 2", ...) is updated as the players answer.
- `roundNote(id, tokenUuid, text)`: puts a few words (the dice rolled) on the line of a player in the card of the rounds
- `playForAgain(id)`: the challenger picks again what the next game is played for (the "Play for" dialog; the x ends the game). Returns `{ ok }`, `{ ok: false, reason: "closed" }` when closed
- `showResults(id, ranking)`: posts the list of the results of one game as `finishSession` does, but the session goes on (a game that is played again and again). Returns whether it was posted
- `stake(id, { prompt, seconds })`: the stake of every game but Poháry Štěstěny, as `session.play` says.
  - For money every player stakes the fixed bet (the dialog shows it without counters), for items one item of their choice (any value), for honor nothing is asked.
  - `Přestat hrát` takes a player out of the session.
  - Returns `{ ok, entries: [{ tokenUuid, userId, status, counts, coins, items, value }] }`.
- `payPot(id, entries, ranking)`: when the game is over.
  - For honor each winner gets a point on `session.tally` and a card posts it.
  - Otherwise whoever is first in `ranking` takes the coins the others staked (split equally in a tie) and, when there is one winner, the items they staked too: the item is taken from the loser and created on the winner, who keeps their own.
  - On a draw no item moves: a card says so, and every user who staked gets a dialog with who drew and what each staked, and the game waits until all confirmed ("Domluveno") or the longest question time ran out; the players hand the items over themselves.
  - A player who staked nothing neither loses nor wins.
  - Posts the bet card.
- `settle(id, tokenUuid, { take, items, give, receive })`: settles one bet on a character, on its owner's client, within what the player confirmed.
  - `items` (ids) are taken (their data is returned as `moved`).
  - `receive` (item data from another character's `moved`) is created, only for a character that confirmed a stake.
  - `take` pfennigs of coins are taken (value, not coins: a gulden is paid with 100 pfennigs if that is what the character has, and change is given).
  - What the character lacks is `debt`: the character pays what it has and a promissory note (an item "Dlužní úpis: <sum>", worth nothing) is made in its inventory, `iou` is then true.
  - `give` pfennigs are paid in coins.
  - Returns `{ ok, taken, debt, given, lost, moved, received, iou }`.
- `moneyText(pfennigs)`: a sum in words, in the fewest coins, the cheapest kind first: "7x Pfennig, 1x Gulden"
- `betCard(id, { title, rows })`: the card of a bet, the same in every game: "<game>: <title>", then for each row "<character> <verb>:" (sází, prohrává, vyhrává) with the money (`counts`: "2x Pfennig, 5x Gulden", or `amount` of pfennigs) and the things (`items`, names only) listed, and for a `debt` the line "<character> nemá <sum> na doplacení. Dlužní úpis vytvořen."
- `ask(id, userId, { prompt, choices, seconds, multi, row })`: asks one player of the session to pick one of 1 to 12 different texts (a dialog with a countdown, 5 to 300 s).
  - With `groups: [{ title, size }]` (a single question) the choices are shown as a board of tiles in titled groups, the sizes adding up to the number of choices: a leading run of dice faces (U+2680-2685) in a choice is drawn large and a closing "(note)" is the small line under it.
  - With `stakes: [{ title, note, odds }]` (instead of choices; `maxStake` is the most for one) the question is a betting table: a tile for each thing to stake on with its grey note, the coins to stake (a counter each for Pfennig, Griwna and Gulden, changed with - and +), the items to stake (the + button picks one from the character's inventory; it counts for its value), what it would win (the dialog multiplies by `odds`, which the player never sees), the totals under them and the buttons Confirm bet and Stop playing.
  - `tokenUuid` names the character that bets (the dialog reads its inventory).
  - `pot: true` is the entry into a game's pot (no winnings shown); with it `mode: "money"` and `ante` (pfennigs) make the stake exactly that in coins, and `mode: "items"` exactly one item of any value.
  - Without `mode` a stake may be anything, also nothing. Nothing limits a stake to what the character holds.
  - The answer is `stakes: [{ counts: [pfennig, griwna, gulden], coins, items: [{ id, name, value }], value }]` (in a round: the same in `results`), and Stop playing is a withdrawal.
  - With `multi: { min, max }` (or `true`) the player ticks some of them instead and Scarmark checks the count.
  - With `row: true` (with `multi` only) the choices may repeat (dice) and are shown as a row of values with a box under each; the reply then also has `indexes`, the positions ticked.
  - Returns `{ ok: true, userId, value }` (`values`, in the order of the choices, for a multiple question) or `{ ok: false, reason }` with reason `refused` (not a running session, not a player of it, a bad question), `offline` or `noAnswer`.
  - Never throws.
- `aim(id, tokenUuid, { title, header, skills, size, tally, seconds })`: the game Sejmi elfa: opens a window with the picture on the client of the player of that token and resolves with `{ ok: true, userId, key, aim: { x, y } }`, the skill the player picked (one of `skills: [{ key, name }]`) and the place they clicked (inside `size: { width, height }`).
  - `tally: { shots, total }` is what the player has so far, `header` a line above the skill, `seconds` how long they have (5 to 300).
  - `{ ok: false, reason }`: "refused", "offline", "noAnswer" (the time ran out) or "withdrawn" (the player closed the window: they are out of the game).
  - The window does not roll: the game rolls the skill itself and answers with `aimResult`.
  - Never throws.
- `aimResult(id, tokenUuid, { landing: { x, y }, ring: { inner, outer }, points, text, last }, seconds)`: shows the player where the shot landed (the rhombus, the circles it could have landed in, the points and the text) in the window of `aim`, and resolves `{ ok: true }` (with `quit: true` when they closed the window, which takes them out of the game) when they pressed "Pokračovat" or `seconds` (5 to 120, default 30) are up.
  - The window stays open for the next `aim` (it only shows "Čekej na ostatní hráče..."); put `last: true` in the shot of the last shot of the game and the window closes.
  - Never throws.
- `hasItem(id, tokenUuid, itemName)`: whether the character of that player holds an item of that name (some of it left; case and spacing do not matter). The owner's own client looks at the documents. Anything doubtful is `false`. Never throws

The session (`getSession`):

```js
{ id, game: { macroUuid, macroName }, initiator: { userId, userName, tokenUuid, tokenName, actorUuid, actorName },
  participants: [ /* the same fields, the challenger first */ ], invitations: [ { userId, userName, status } ],
  wager, play, ante, tally, rounds, withdrawn, state, createdAt, expiresAt, startedAt, status, result }
```

`wager` is what the game is played for, in words. Poháry Štěstěny has no such thing: every player bets what they like.

Every other game is played for one of three things, picked by the challenger with a radio button: honor (nothing is staked; `session.tally` counts the wins of each player and a card shows the tally), money (a fixed bet, `session.ante` pfennigs, the same for everyone, paid in coins by value) or items (every player stakes one item of their choice; its value is not checked; the winner takes the items the others lost and keeps their own, and nothing is converted to money. On a draw no item moves and a card tells the players to settle it at the table).

`session.play` is "honor", "money" or "items" (empty for a free game). A money game without coins is played for honor.

`status`: `inviting` (the answers are awaited), `running` (the macro was started), then `finished` (the game said so; a `ranking` in the result is posted), `cancelled` (too few players, or the challenger's token is gone) or `failed` (the macro threw; `result.error`). Times are `Date.now()` milliseconds.

Why `ask` and nothing more: it covers "ask for a choice, wait for the player, receive a validated answer". A roll is `ask` ("Roll") followed by the macro rolling: the dice are then rolled on the challenger's client and a player cannot report a number of their own. Telling everybody the result is a chat message the macro posts. Waiting for a turn is the macro awaiting `ask`. If a game needs more, extend this API, never open a channel in the macro.


## The results

A game that ranks its players ends with `api.finishSession(session.id, { ranking: [...] })`. Scarmark posts one chat card, "<game> - results": the bet (if there is one), then every player of the session from the winner to the last, with the character, the user in brackets and a short note of the game. The game writes no list and no names of its own: the names come from the session.

Each entry of `ranking` is `{ tokenUuid, score?, detail?, place? }`:

- `tokenUuid`: a player of the session (a token that is not one, or a repeated one, is left out).
- `score`: a number or a list of numbers, the higher the better; a list is compared one by one, the first number deciding. When every named player has a score, Scarmark orders them by it and players with the same score tie (1, 2, 2, 4). The game only computes the scores.
- `detail`: a note shown after the name (up to 120 characters), for example the hand.
- `place`: only for a game that gives no scores: the entries stay in the order the game gave and the same `place` is a tie (a missing one is the position).

A player the game does not name is listed last, tied. A result without a `ranking` posts nothing (the game says its own result in the chat).

