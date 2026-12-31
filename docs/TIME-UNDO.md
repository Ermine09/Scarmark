# Undo of a move of the time

A GM who presses a button of the time panel by mistake (`+1 d`, Set date and time, Go to in the calendar) can take the move back with the undo button in the top left corner of the panel. Everything time changed comes back, not only the clock.

## What the button does

- **Where:** top left corner of the time panel, GM only, also in the compact panel. Greyed while there is nothing to undo. Its tooltip says how many moves are left ("Undo the last move of the time (2 left)").
- **How many:** the last 3 moves (`TIME_UNDO_STEPS`, config/time.mjs). Each click undoes the newest one; the older ones follow.
- **Survives a reload:** the saved moves are in the world setting `timeUndo` (`{ moves: [{ at, from, state }] }`, hidden), not in memory.
- **Which moves are saved:** the ones that go through `advanceTime` and `setWorldDate` (helpers/world-time.mjs): the six step buttons (back ones too), Set date and time, Go to in the calendar window. A combat round moves the time on its own and is not saved.

## What is saved before a move and given back

| What time changes | How it is saved | What undo does |
|---|---|---|
| A wound heals: days, Wound Level, clock, vital state | every injury of every actor, whole (`wound` entry) | puts `woundLevel`, `healDays`, `healStamp`, `vital` back (`WOUND_TIME_FIELDS`); other fields (a name, notes) edited since stay |
| A wound that healed to 0 is deleted | the same entry | makes it again with the same id and its saved clock |
| A timed effect starts (a staged poison), runs out, is marked run out | every effect with a duration in world time, an end stamp, a wait for its start, or the flag that takes its item away (`isTimeDriven`), on actors, on their items and on world items | puts `disabled`, `start.time`, `duration.expired`, the end stamp and the wait back; a key the start added is removed |
| An effect that ran out is deleted | the same entry | makes it again with the same id |
| The end of an effect puts its followers on | none (it did not exist) | deletes an effect that appeared in the 10 seconds after the move (`TIME_UNDO_WINDOW_MS`); one made by hand later is left |
| The end of an effect takes its item away (`removeItemOnExpiry`) | the whole item with its effects (`item` entry) | makes it again with its effects (`keepId`, `keepEmbeddedIds`) |
| The world time and what follows it (scene darkness, the panel) | the time before the move (`from`) | `game.time.advance(from - now)`; the darkness and the panel follow by their own hooks |

## How it works

1. `advanceTime` and `setWorldDate` call `recordTimeMove` (helpers/time-undo.mjs) before the move: `collectTimeState` reads the entries above, the move is saved with the real time (`at`) and the world time before it (`from`), and only the last 3 are kept (`withMove`). A failure to save is a warning and does not stop the move.
2. The button runs `undoTimeMove`: the time goes back, `planUndo` (rules/time-undo.mjs, pure) compares the saved entries with the state now and returns `create`, `update`, `remove`; `applyPlan` does them (items first, they bring their effects; a recreated wound has its clock written over, because a new wound starts its clock at the world time, foundry/injury-hooks.mjs); the move is dropped from the list.
3. While an undo runs and 2 seconds after (`TIME_UNDO_QUIET_MS`), `isUndoingTime()` is true and the three sweeps that react to the time stay off (healing, helpers/healing.mjs; effect expiry, foundry/effect-expiry.mjs; the events of a day, foundry/history-events.mjs). Without that they would heal and expire everything again at the old time, a moment after it was put back.

## Limits (what undo does not do)

- It does not take back what a move told: the chat card of a new day or month, the chat line and follower of an effect that ran out. A day announced stays announced, so moving to it again does not post it twice.
- It does not take back what was done by hand after the move (damage, rolls, a wound added). A wound or effect the GM added after the move stays; only an effect that appeared in the 10 seconds after the move counts as the move's own.
- A combat round and any module that moves the time by itself are not saved.
- With two GMs connected, the sweeps of the other GM's client do not know about the undo. Use one GM for it.
- The saved state is every wound and timed effect of the world, 3 times, in one world setting: a world with very many of them makes it large.

## Files

- `module/rules/time-undo.mjs` - pure: `isTimeDriven`, `planUndo`, `withMove`, `entryKey`. Test: `tests/time-undo.test.mjs`.
- `module/helpers/time-undo.mjs` - `recordTimeMove`, `undoTimeMove`, `undoDepth`, `isUndoingTime`, and the collecting and applying.
- `module/helpers/characters.mjs` - `effectHolders` (also used by the effect sweep).
- `module/sheets/time-panel.mjs`, `templates/dialogs/time-panel.hbs`, `css/foundry/time-panel.css` - the button (`.sm-time-undo`).
- `config/time.mjs` - `TIME_UNDO_STEPS`, `TIME_UNDO_WINDOW_MS`, `TIME_UNDO_QUIET_MS`, `WOUND_TIME_FIELDS`. Setting: `SETTINGS.timeUndo`.
