# Macro API

What a macro of an Action ("when ... do run macro") can use, and the hooks other modules can listen to.

## What a macro run by an action receives

A macro run by an Action gets these variables (a script macro reads them from its `scope`):

| Name | What it is |
|---|---|
| `actor` | the character the action acts as (the one that carries the item, or the one that opened the sheet) |
| `speaker` | `ChatMessage.getSpeaker({ actor })` |
| `item` | the document that has the action (an item, a chest) |
| `actionCard` | the Action Card of this run, see below |


## The order of a run

1. All the other actions run: effects, messages, removals, alterations, tests; right after a test, the actions that wait for its outcome.
2. The Action Card is posted to the chat.
3. Only then do the macros run, in the order of their actions, then the macros that waited for an outcome.

The Action Card already exists in the chat when the macro starts. "The Action Card" is the one card the run posted: its lines, the tests and their dice. A run that posted no card (a trigger that does not announce itself and an action that said nothing) has no card; the first append then makes one.

## actionCard

```js
await actionCard.appendText("Additional information");   // escaped: <b> shows as text
await actionCard.appendHTML("<p>Custom content</p>");    // as it is: only for macros you trust
actionCard.message;                                       // the ChatMessage (null until a card exists)
```

- An append changes the existing chat message. It does not post a second one.
- Appends run one after the other, in the order they were called, even when the macro does not `await` each of them. `await` the last one to know it is done.
- An append that fails (for example the user may not change the message) rejects the promise of that call only.

## Hook: scarmark.actionCardCreated

Called after the Action Card of a run is posted, before its macros run. Called only when a card was posted.

```js
Hooks.on("scarmark.actionCardCreated", ({ message, actionCard, actor, item, trigger }) => { /* ... */ });
```

`trigger` is the key of the trigger that set the run off (a key of `ACTION_TRIGGERS` in `module/config/actions.mjs`: `owned` (retired), `inspected`, `carried`, `used`, `consumed`, `hit`, `region`, `placed`, `taken`, `destroyed`, `outcome`, and for a trap's behavior the twelve results `spotCs`, `spotMs`, `spotMf`, `spotCf`, `avoidCs` ... `disarmCf`; the internal `goesOff` is what a trap's actions run as).

## Games of the challenges

A macro in the games folder (docs/CHALLENGES.md) is run by a challenge, not by an action. It gets `sessionId` in its `scope`, with `actor` and `token` of the challenger, and uses `game.scarmark.challenges`:

| Member | What it does |
|---|---|
| `listGames()` | the games the user can run: `{ macroUuid, name, bet }` |
| `getSession(id)` | a data-only copy of the session (the players, the invitations, the status), or `null` |
| `saveState(id, state)` | keeps the plain-data state of the game, so it goes on after a reload (`scope.resumed`; docs/GAME_MACROS.md) |
| `finishSession(id, result)` | the game is finished; `result` is plain data; true once, only for a running session |
| `round(sessionId, { prompt, choices, seconds })` and `roundNote(sessionId, tokenUuid, text)` | a round for every player still in the game, closed when each answered, withdrew or timed out (docs/CHALLENGES.md) |
| `ask(id, userId, { prompt, choices, seconds })` | asks a player of the session to pick one choice: `{ ok, userId, value }` or `{ ok: false, reason }`; never throws. `multi: { min, max }` lets the player tick several (the result has `values`) |
| `aim(sessionId, tokenUuid, request)` and `aimResult(sessionId, tokenUuid, shot, seconds)` | the shot of Sejmi elfa: a window on the player's client to click where to aim, and where it landed (docs/GAME_MACROS.md) |
| `showResults`, `playForAgain`, `stake`, `payPot`, `settle`, `betCard`, `moneyText`, `hasItem` | the results of a game that is played again, the money and items of a bet, and the item check; all in docs/GAME_MACROS.md |

A game is played alone or with any number of opponents (see docs/CHALLENGES.md). A game never sends invitations, counts time or opens a channel of its own.
