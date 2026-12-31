# Traps

## Make a trap

1. On a gear item tick **Trap**. A Trap tab appears.
2. Choose what it is: **a trap on the map** (a beartrap) or **a trap in an item** (a rigged chest or lock), when it goes off, and what happens after it catches someone.
3. Set the difficulty of the three rolls: Spotting, Avoiding, Disarming.
4. Open a result to say where it leads, whether the character learns the trap (not on a disarm result: they know it already), the chat message, and what else it does (+ Add: injury, effect, roll table, macro). A folded result shows all this in short, wrapped when long. The defaults work as they are; only the harm has to be added.
5. Drag the item onto the map: one item, one trap. Pick up on the trap's sheet gives it back.

A container actor is rigged with the GM's **Rigged** tick and set on its Trap tab.

## The flow

Everything happens on one chat card. A trigger (a step into the region, a rigged thing opened or taken) starts with the spot roll. Each roll has four results, and each result leads to one of these, only forward:

| Leads to | After spotting | After avoiding | After disarming |
|---|---|---|---|
| Nothing else happens | yes | yes | yes |
| The trap catches the character | yes | yes | yes |
| Go on to avoiding | yes | | |
| Go on to disarming | yes | yes | |
| The trap is disarmed | | | yes |

The defaults:

| | Critical success | Success | Failure | Critical failure |
|---|---|---|---|---|
| Spotting | nothing | go on to avoiding | caught | caught |
| Avoiding | nothing | nothing | caught | caught |
| Disarming | disarmed | disarmed | caught | caught |

- By default the character learns the trap, except on a spotting success and on a critical failure of spotting or avoiding.
- The actions of every result passed on the way run at the end, and the character learns the trap if any of those results says so.
- A character without the tested skill fails to spot or avoid, and cannot start a disarm.
- An unarmed trap, and one whose form was never changed, does nothing.

## The card

One card for the whole trap. It opens with what the character did (walks on; takes a careful look at the thing; picks the thing up), without the trap's name, then goes roll by roll: the test, and under it the messages, wounds and effects of its result, in that order.

## Difficulty

Each roll has a tier, a test and a modifier. The default tests: Perception to spot, Agility to avoid (Dexterity for a trap in an item), Dexterity to disarm.

| Tier | Attribute 6 / skill 30 | 10 / 50 | 16 / 80 | 20 / 100 |
|---|---|---|---|---|
| 0 | 72 % | 80 % | 92 % | 95 % |
| 1 | 52 % | 60 % | 72 % | 80 % |
| 2 | 37 % | 45 % | 57 % | 65 % |
| 3 | 22 % | 30 % | 42 % | 50 % |
| 4 | 7 % | 15 % | 27 % | 35 % |
| 5 | 5 % | 5 % | 17 % | 25 % |

- Each point of an attribute above or below 10 changes the chance by 2 %, and so does every 5 points of a skill above or below 50.
- No roll of a trap goes below 5 % or above 95 %.
- The modifier is added to the target of the d100: +10 is easier, -10 harder. Use the tier for the trap, the modifier for the place.
- Disarm tier 0 is no roll: disarming works and the trap comes back whole.

## After it catches someone

| | Trap on the map | Rigged item or container |
|---|---|---|
| Stays armed | can catch again | rolls once for each character |
| Stays unarmed | does nothing until the GM unticks Unarmed | the same |
| Is removed | its parts stay as a pile | Rigged is unticked, the thing stays |

A trap that was only noticed or avoided is not used up. An unarmed trap picked up from the map is armed again; a rigged item stays unarmed.

## Who sees it

- A trap does not go off for those who know it, and only they and the GM see its token. A rigged item is seen by everybody.
- Whoever sets a trap knows it, except the GM: monsters and guards walk into the GM's traps.
- The GM adds and removes those who know it on the trap's sheet; this is also how a search is played. A player stands for the characters they own, the GM for the creatures no player owns.
- A guard that knows the trap walks over it, or around it when "Can be passed once known" is off ([PATROLS](PATROLS.md)).

## Disarming

A player double-clicks the token of a trap they know. No roll for the one who set it, at disarm tier 0, or when the trap is unarmed.

| Result | Trap on the map | Trap in an item |
|---|---|---|
| No roll | the whole trap | the item without the trap |
| Critical success | its parts and a formula for making it | the item without the trap |
| Success | its parts | the item without the trap |
| Failure | it goes off on them, even though they know it | the same |

## A rigged item

It goes off when a player opens it (**is inspected**, once for each character) or takes it off the map (**is picked up**). A rigged container only when opened. For the GM it never goes off.

- Who does not know it is rigged rolls to spot it. On a success they are asked: go on (the avoid roll follows) or disarm it.
- Who knows it is asked at once. Who set it takes it with no roll.
- Closing the question leaves the thing as it was, but they know it is rigged; the avoid roll still waits.
- Otherwise they end up with the item, caught or not.

## Injuries

Add > Injury has the fields of the injury sheet. The time is filled in when it happens.

- Location: none, any, a random one in the High, Mid or Low zone (weighted as in combat), or a named one.
- Side: random, both (two injuries), left, right, or that of the last injury.
- Poison and disease have no location and may be Wound Level 0.

## Effects

Add > Effect makes a real effect on the trap, blank or copied from the library.

- On the trap it does nothing and its time does not run (`isTrapEffect`). The one caught gets a copy that starts then.
- Results with the same library effect share one copy; deleting the last of them deletes it.
- Clicking an older action that names a library effect makes the trap's own copy first.

## Library traps

The texts, wounds and effects of the library traps are kept in the packs; change them there.

- They follow the default flow. A trap that holds the character or is all around them (beartrap, snare, net, glue, pit, bells) is known after a critical failure too.
- A critical failure is one worse wound (as a rule Wound Level 3-4 instead of 1-2), not a second small one. Net, snare, glue and flash powder only wound then.
- A failed disarm hurts what was near the mechanism, mostly a hand.
- Places: what is stepped on hits the shin (there is no foot), the blade the thigh, the crossbow the High zone (never a leg), the pit the Low zone, a critical fall into it the torso.
- Other tests to avoid: the needle Dexterity (it is in a handle), the bait Will. The avoid roll has a -10 modifier, spotting the needle -20.
- **Stay armed:** pit, nail board, glue, rope, bells, glass shards, caltrops. **Unarmed:** beartrap, snare, net, spring blade, log, falling stone, poison needle. **Removed:** flash powder, powder charge, smoke, landslide, burning oil, bait, crossbow, rigged chest.
- The bells hurt nobody (but a critical failure trips, and the wire can cut who disarms it).


## Debugging

`scripts/tools/debug-trap-editing.js` (GM): On lets players edit every trap of the world and unlocks the packs gear, actors and formulas; Off puts it all back. Run On again for traps made since.

## In the code

| What | Where |
|---|---|
| Settings | `system.trap` of a gear item or container, `system` of a trap actor ([CONTRACT](CONTRACT.md) "Traps"); config/traps.mjs, data/shared-fields.mjs `trapFields` |
| Pure rules | rules/trap-actors.mjs |
| The flow, on the player's client | helpers/trap-trigger.mjs |
| Setting, taking and spending, on the GM's client | helpers/trap-actors.mjs |
| Who sees a token | helpers/trap-knowledge.mjs |
| The form | view/trap-view.mjs, sheets/trap-form.mjs |

- A trap has one behavior, the only row of `behaviors`; the first change of the form makes it. Its id is kept: the region behavior and the path of the actions name it.
- A roll and a level make a slot (`spotCs` ... `disarmCf`): the key in `results` and the `when` of the actions. The message of a result is the action `message-<slot>`.
- Tiers: `spotTier`, `tier` (avoid), `disarmTier`. Modifiers: `notice.difficulty` of the behavior (spot), `avoidModifier`, `disarmModifier`.
- `knownBy` holds actor uuids and `User.<id>`. For rigged things, which have no token to write on, the character has the flags `knownTraps` and `inspectedTraps`.
- A trigger the kind does not offer is read as the first one it has (`triggerOf`).

## Older formats

`migrateTrapSettings` converts them when they load:

- Only the first behavior is kept. Its frequency "once" becomes `after: "spent"`, as does the old "removed".
- `disarmDifficulty` becomes `disarmModifier`; a missing `disarmTier` is a copy of `tier`.
- Notice and avoid messages become message actions.
- Old triggers become results: `noticed` spotCs and spotMs, `avoided` avoidCs and avoidMs, `spottedCrit` spotCs, `avoidedCrit` avoidCs, `disarmedCrit` disarmCs, `goesOff` every failure, `caughtCrit` every critical failure. An action for several results is copied to each (`<id>-<slot>`).
- A rigged item that waited for a step waits to be inspected.

## Open

- Balance: a normal person rarely escapes a trap (two rolls). The chances should go up; not decided how.
- Disarm conditions beyond the roll (a tool in the inventory): later.
- Seeing a trap from a distance as a trigger: not needed now.
