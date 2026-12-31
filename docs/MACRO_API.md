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

A quick way to see it work: `scripts/macros/demo-action-card.js` (GM macro) puts a demo item and a demo macro on a character, and removes them again.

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

`trigger` is the key of the trigger that set the run off (`used`, `consumed`, `inspected`, `hit`, `owned`, `region`).
