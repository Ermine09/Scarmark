# Library content

The content in the system compendiums (packs/). Names are Czech with the English original in `flags.world.smCsOriginal`, like the rest of the compendiums; effect names carry their verb, so a card reads "Max je jat hrůzou." (masculine forms in the name; the feminine form is stored as the flag `femaleName` and used for a woman, module/rules/effect-forms.mjs).

**Source** says where the numbers come from: **table** = the result text of that roll table (rules already in the system), **pack** = an existing compendium entry, **proposal** = a number chosen by the author, to be checked by the owner.

## How an item affects its owner

| Item | Way | Acts |
|---|---|---|
| Trait, injury (wound, disease, poisoning) | a character effect with Transfer ticked | always |
| Armor | a character effect with Transfer ticked | only while worn (`isOfArmorNotWorn`, foundry/worn-effects.mjs) |
| Gear, weapon, missile, container | a character effect with Transfer ticked, or an "add effect" action "While carried" that copies a library effect onto the character (flag `carriedBy`) | only while carried, in carried containers too (`isOfItemNotCarried`) |
| Consumable gear (drinks, food) | a character effect without Transfer | goes on the one who consumes it (helpers/consume.mjs) |
| Any item, when something happens (used, hit, destroyed ...) | an action | when it runs |

On the effect sheet of an item the first choice offers the character as well as the item's own kind (`TRANSFER_ITEM_TYPES`, config/actions.mjs).

- Transfer is ticked by itself when a character effect is added from the library, or an effect is switched to the character, on an item that is not consumable (`transfersToOwner`, view/effects-view.mjs); the tick can be taken off, and an effect saved before is never changed.
- A Transfer effect and a "While carried" action do the same for a carried item: the action is handy when many items share one library effect, which is then edited in one place.
- The "owned" action (it ticks Transfer, flag `ownedByAction`) still works for what uses it; no library item does.

## Life of a timed effect

1. **Start.** An effect put on a character starts at the world time it is made (Foundry). An effect of an item starts when the item comes to a character, and only when it ends the item (`removeItemOnExpiry`) or hands over followers (`follower`) (`startsOnArrival`, foundry/effect-expiry.mjs); one that already counts keeps its time when the item is given on or split. An effect in a compendium or in the Items sidebar has no start and never runs out.
2. **End time.** The start plus the duration, or the stamp `expireWorldTime` when Consume set one (`effectEndTime`, rules/time.mjs). Durations in rounds and turns are left to Foundry's combat.
3. **Wait.** A line of a potion with a delay is put on switched off with `startsAt`; when the time comes it is switched on and counts from that moment (`startUpdate`, rules/potions.mjs).
4. **Run out.** On every change of the world time the active GM's client looks at all actors, their items and the world items (`sweepScarmarkEffects`): an effect whose time is up first hands over what it keeps (`runFollower`, helpers/potion.mjs: its followers go on the same document, its end message to chat), then it is deleted. An effect flagged `removeItemOnExpiry` takes its whole item with it instead.
5. **Undo.** Time undo puts the ended effects and items back and deletes the followers that appeared with the move (docs/TIME-UNDO.md).

Fish (Ryby): "Čerstvá" lasts 6 hours from when the fish comes to a character; its followers are "Smradlavá" (on the fish) and "Páchne" (Transfer, Presence -1 on the one carrying it). A stack of fish shares one effect, so a stack stinks as one.

## Character effects (Character effects)

The effects that say "loses the action" (se jen kryje, strnul strachy, je zdrcen hrůzou, je ochromen strachem, se zhroutil, váhá, se nehne z místa) are flagged loseAction: when the bearer's turn comes in a combat, the chat says the turn is lost.

### Fear (3 Fear Test Failure, 4 Fear Test Critical Failure), until removed

| Czech | English | Changes | Table result | Source |
|---|---|---|---|---|
| je jat hrůzou | is filled with dread | Combat skills -30, Esoterics -30 | 3: 1-2 Dread | table |
| se jen kryje | only defends | none (loses the action) | 3: 3-4 Defensive Reflex | table |
| prchá v hrůze | flees in terror | defense rolls -10 | 3: 5 Terrified Flight | table |
| strnul strachy | is frozen in fear | defense rolls -20, Move = 0 | 3: 6 Frozen in Fear | table |
| je zdrcen hrůzou | is overwhelmed by horror | defense rolls -20 | 4: 1-2 Overwhelmed by Horror | table |
| prchá ve slepé hrůze | flees in blind terror | defense rolls -20 | 4: 3-4 Blind Terror | table |
| je ochromen strachem | is paralysed with fear | defense rolls -30, Move = 0 | 4: 5 Paralysed | table |
| se zhroutil | has broken down | Move = 0 (no defense: by hand) | 4: 6 Emotional Breakdown | table |

### Panic (1 Panic Test Failure, 2 Panic Test Critical Failure), until removed

| Czech | English | Changes | Table result | Source |
|---|---|---|---|---|
| je nervózní | is nervous | Combat skills -10, Esoterics -10 | 1: 1-3 Nervousness | table |
| se třese | trembles | Combat skills -20, Esoterics -20 | 1: 4-5 Trembling | table |
| váhá | hesitates | none (loses the action) | 1: 6 Hesitation | table |
| propadá panice | panics | Combat skills -20, Esoterics -20 | 2: 1-3 Panic | table |
| se nehne z místa | freezes up | none (loses the action) | 2: 4-5 Freezing Up | table |
| prchá | flees | none (flees, only defends) | 2: 6 Flight; Spirit Shock 76-88 | table |

### Spirit Shock

| Czech | English | Changes | Lasts | Table result | Source |
|---|---|---|---|---|---|
| je otřesen magií | is jolted by magic | Spirit tests -20, spell rolls -20 | 3 rounds | 1-25 Jolt | table |
| nevnímá magii | is blind to magic | none | 4 hours | 26-45 Psychic Blindness | table |
| třese se a je mu zle | trembles and feels sick | every roll -10 | 2 hours | 46-60 Tremors and Nausea | table |
| vidí přeludy | sees things | none | 4 hours | 61-75 Hallucinations | table |
| pozbyl jedné nauky | has lost an art | none | until removed | 89-96 Lost Art | table |
| trpí dlouhým šokem | suffers a lasting shock | none | until removed (1d6 days) | 97-99 Stress | table |

Not made: Soul Scar (100, a Psyche Trait the GM picks).

### Random Narcotic Effect, no numbers, until removed

| Roll | Czech | Table result |
|---|---|---|
| 1 | věří, že je nepřemožitelný | False Heroism |
| 2 | má svět jako z peří | The World Is Soft Now |
| 3 | by smlouval i se smrtí | Unshakable Confidence |
| 4 | chápe smysl všeho | Philosophical Clarity |
| 5 | reaguje opožděně | Delayed Reaction |
| 6 | miluje všechny kolem | Overwhelming Empathy |
| 7 | musí vše vysvětlit nahlas | Heroic Monologue |
| 8 | má údy jako z gumy | Rubber Limbs |
| 9 | na sobě cítí boží zrak | Divine Favor |
| 10 | nechce vstát ze země | The Floor Is a Trusted Friend |
| 11-12 | mluví neznámým jazykem |  |
| 13-17 | má neviditelného druha |  |
| 18-25 | má halucinace |  |

### Grooming and the inn (proposals, after the old "Freshly shaved": Presence +1), one at a time

| Czech | English | Changes | Lasts |
|---|---|---|---|
| je čerstvě umyt | is freshly washed | Presence tests +5 | 1 day |
| je hladce oholen | is freshly shaved | Presence +1 | 1 day |
| je učesán | is combed | Presence tests +5 | 8 hours |
| má čisté šaty | wears clean clothes | Presence tests +5 | 1 day |
| je dobře najeden | is well fed | Endurance +1 | 8 hours |

### What traps leave (proposals)

| Czech | English | Changes | Lasts |
|---|---|---|---|
| vězí v pasti | is held by a beartrap | Move = 0, defense rolls -20 | until removed |
| uvízl v oku | is caught in a snare | Move = 0 | until removed |
| střepy v noze | has shards in the foot | Move -3 | until removed (from the trap rework) |
| hřeb v noze | has a nail in the foot | Move -3 | until removed (same macro) |
| trn v noze | has a spike in the foot | Move -3 | until removed (same macro) |
| je oslepen dýmem | is blinded by smoke | attack -20, defense -10, Perception tests -20 | 1 round (again every step into the smoke) |
| je zapleten v síti | is tangled in a net | Move = 0, attack -20, defense -20 | until freed |
| je sražen kládou | is knocked down by a log | Move = 0, defense -20 | 1 round |
| je oslepen zábleskem | is dazzled by a flash | attack -20, defense -10, Perception tests -20 | 2 rounds |
| je otráven jehlou | is poisoned by a needle | all rolls -10 | 4 hours |

## Weapon effects (Weapon effects)

Two effects that the alter actions put on a weapon the player picks (the pack holds nothing else):

| Czech | Changes |
|---|---|
| zbraň je přebroušena | impact +1 for edged and piercing |
| zbraň je opravena | none (the repair itself is done by the action) |

## Action entries (Actions)

| Czech | English | Does |
|---|---|---|
| Kompletní lázeň | Full bath | a bundle: is freshly washed, is freshly shaved, is combed |
| Umýti se | Wash | is freshly washed |
| Oholiti se | Shave | is freshly shaved |
| Učesati se | Comb your hair | is combed |
| Převléci se do čistého | Put on clean clothes | wears clean clothes |
| Hodovati | Eat well | is well fed |
| Obvázati ránu | Bandage a wound | change: Heavy Bleeding = 0 on a wound the player picks (the injury rule: a bandage stops it) |
| Nabrousiti zbraň, Spraviti zbraň, Spraviti zbroj | Sharpen weapon, Repair weapon, Repair armor | alter: a weapon or armor the player picks gets the weapon effect or the repair |
| Navoněti se, Navoněti se luxusním parfémem, Oholiti druhého | Use perfume, Use luxury perfume, Shave another | the effect on the one picked next to you (or yourself) |
| Zkouška strachu | Fear test | WIL test; failure: rolls 3 Fear Test Failure, critical failure: 4 Fear Test Critical Failure (their results put the effects on) |
| Zkouška paniky | Panic test | WIL test; failure: 1 Panic Test Failure, critical failure: 2 Panic Test Critical Failure |
| Duchovní otřes | Spirit Shock | rolls Spirit Shock (its results put the effects on) |

The fear and panic tests are WIL tests (Dreadmist Oil says "WILL/Fear checks"); the multiplier is asked as for any attribute test.

## Saved regions (Regions)

There is no system compendium of regions. The traps are gear items with Trap ticked, in the compendium "traps" (Pasti), next section.

## Compendiums of items (2026-12-30)

Food and drink are in "food" (Mok a krmě), bags and cases in "bags" (Zavazadla a pouzdra). The folders of the former "gear-funny" (Kejkle všeliké) are in "gear" (Výbava).

## Items (traps)

Since 2026-12-30 the traps are in the compendium "traps" (Pasti), no longer in Gear. Their difficulties (spot / avoid / disarm, [TRAPS](TRAPS.md#difficulty)); where the tables below say otherwise, this one counts:

| Trap | Difficulty | Trap | Difficulty |
|---|---|---|---|
| Ježci proti jízdě | 0 / 1 / 0 | Past na medvědy | 2 / 3 / 3 |
| Past ze střepů | 1 / 1 / 0 | Kyvná kláda | 2 / 3 / 3 |
| Prkno s hřeby | 1 / 1 / 1 | Sesuv | 2 / 3 / 3 |
| Lepící past | 1 / 2 / 1 | Jáma s kůly | 3 / 2 / 1 |
| Napnuté lano | 2 / 1 / 1 | Otrávená návnada | 3 / 2 / 1 |
| Drát se zvonci | 2 / 2 / 1 | Dusivý kouř | 3 / 2 / 2 |
| Oko na zvěř | 2 / 2 / 1 | Zábleskový prášek | 3 / 0 / 0 |
| Padající kámen | 2 / 2 / 2 | Čepel na pružině | 3 / 3 / 3 |
| Lapací síť | 2 / 2 / 2 | Prachová nálož | 3 / 3 / 4 |
| Ohnivá past s olejem | 2 / 2 / 2 | Nastražená kuše | 3 / 4 / 3 |
| Jedová jehla | 2 / 3 / 4 | Nastražená truhlička | 4 / 3 / 3 |
| Propadlo | 2 / 2 / 1 | Vymrštěná větev | 2 / 2 / 1 |
| Pytel s vápnem | 2 / 2 / 1 | Závěsná smyčka | 3 / 2 / 2 |
| Šipková past | 3 / 3 / 3 | Jehla v zámku (rigged) | 4 / 3 / 3 |

The last six are new (2026-12-30) and have no modifiers.

These items are traps (gear items with Trap ticked, with behaviors that have Notice and Avoid tests, injuries and effects as shown).

- Since 2026-12-11 ([TRAPS](TRAPS.md)) the Avoid column is only what is stored: every trap that goes off rolls Agility x (6 - tier) + its avoid modifier, whatever the column says, and the old disarm bonus became the disarm modifier.
- Since 2026-12-16 every library trap has its spot tier, tier, passable and the actions of its critical moments (docs/TRAPS.md).

| Item | English name | Shape/Size | Frequency | Notice | Avoid | What happens |
|---|---|---|---|---|---|---|
| Past na medvědy | Beartrap | circle, 1 square | once | PER test, +0 | AGL test, +0 | on failure: injury "Sevřená noha (past)" WL 2, Heavy Bleeding; effect "vězí v pasti" (is held by a beartrap: Move = 0, defense rolls -20); message "Čelisti pasti sklapnou na noze postavy {character}." |
| Ježci proti jízdě | Caltrops (5 fts) | square, 1 square | always | (none) | AGL test, +0 | on failure: injury "Propíchnuté chodidlo" WL 1; message "{character} šlápne na ježka." |
| Oko na zvěř | Snare | circle, 1 square | once | PER test, +0 | (none) | on failure: effect "uvízl v oku" (is caught in a snare: Move = 0); message "Smyčka se utáhne kolem nohy postavy {character}." |

Also: **Drát se zvonci** (Tripwire with bells: 0.25 kg, 8) and **Prkno s hřeby** (Spiked board: 2 kg, 3). Weights and prices are proposals.

| Item | English name | Shape/Size | Frequency | Notice | Avoid | What happens |
|---|---|---|---|---|---|---|
| Drát se zvonci | Tripwire with bells | square, 1 square | once | PER test, +0 | (none) | message "{character} zavadí o drát a zvonce se hlasitě rozezvoní!" |
| Prkno s hřeby | Spiked board | square, 1 square | once | PER test, +0 | AGL test, +0 | on failure: injury "Propíchnuté chodidlo" WL 1; message "{character} šlápne na prkno s hřeby." |

More traps (made in the pack directly, not by the macro; weights and prices are proposals; the tests of a trap cannot roll a Vitality test, so the poison of the needle works at once):

| Item | English name | Shape/Size | Frequency, after | Notice | Avoid | What happens | Made of |
|---|---|---|---|---|---|---|---|
| Lapací síť | Net trap | circle, 2 squares | once, stays | PER test, +0 | AGL test, +0 | effect "je zapleten v síti" | 6 Twine, 2 Stick, Cord |
| Nastražená kuše | Tripwire crossbow | square, 1 square | once, spent | PER test, +0 | AGL test, +0 | injury "Zásah šipkou z kuše" WL 2 | Crossbow stock, prod, Trigger mechanism, Bolt shaft and head, Twine |
| Čepel na pružině | Spring blade trap | square, 1 square | once, stays | PER test, +0 | AGL test, +0 | injury "Sečná rána z pasti" WL 2, Heavy Bleeding | Steel blade, Spring, Iron fittings |
| Past ze střepů | Glass shard trap | square, 1 square | always, stays | (none) | AGL test, +0 | injury "Pořezané chodidlo" WL 1, Heavy Bleeding | 5 Glass shard |
| Jedová jehla | Poison needle trap | square, 1 square | once, stays | PER test, -20 | (none) | injury "Vpich jehly" WL 1; effect "je otráven jehlou" | Needle, Spring |
| Kyvná kláda | Swinging log trap | square, 3 squares | once, stays | PER test, +0 | AGL test, +0 | injury "Úder kládou" WL 2; effect "je sražen kládou" | 2 Wooden plank, 2 Cord, Iron fittings |
| Zábleskový prášek | Flash powder | circle, 2 squares | once, removed | (none) | (none) | effect "je oslepen zábleskem" | (none) |

More traps of 2026-12-17 (weights and prices are proposals, spot tier / tier in the second column):

| Item | Spot / tier | Shape/Size | Frequency, after | What happens | Made of |
|---|---|---|---|---|---|
| Prachová nálož | 3 / 3 | circle, 3 squares | once, removed | injury "Popálení výbuchem" WL 2; effect "je sražen výbuchem" (Move = 0, defense -20, 1 round) | 2 Black powder, Wick, Cord |
| Dusivý kouř | 3 / 2 | circle, 3 squares | once, removed | injury "Podrážděné plíce" WL 1; effect "je oslepen dýmem" | Sulphur, Ammonia spirit, Wick |
| Sesuv | 2 / 3 | square, 4 squares, cannot be passed | once, removed | injury "Zasypání sutí" WL 2; effect "je zasypán sutí" (Move = 0, attack -20, defense -20, until freed) | 3 Stone, Cord, 2 Stick |
| Nastražená truhlička | 4 / 3 | rigged item, is inspected | once, spent | injury "Říznuté prsty" WL 1, Heavy Bleeding; a disarm only takes the trap off it, so no parts | (none) |

Existing items get actions (an item that already has actions is left alone):

| Item | Compendium | Gets |
|---|---|---|
| Břitva (Razor) | Gear | usable: Shave |
| Hřeben (Comb) | Gear | usable: Comb your hair |
| Mýdlo (Soap) | Gear | usable: Wash |
| Obvaz (Bandage) | Gear | consumed: Bandage a wound |
| Lázeň (Bath) | Services | consumable; consumed: Full bath |
| Praní prádla (Laundry) | Services | consumable; consumed: Put on clean clothes |
| Jídlo luxusní (Meal, luxury), Hostina (Feast) | Services | consumable; consumed: Eat well |

Copies of entries remember their entry, so Synchronize children of an entry (or Update from library) keeps the items the same.

## Table results

The effects above are attached to the results of 3 Fear Test Failure, 4 Fear Test Critical Failure, 1 Panic Test Failure, 2 Panic Test Critical Failure, Spirit Shock and Random Narcotic Effect: a roll-table action that draws the result puts the effect on the one who rolls. A result that already has attachments is left alone.

## Not made (no rule to go by)

The potions, salves and tinctures of Alchemy say how long they last and how toxic they are, but not what they do (Potion of Might II, Ironhide Salve, Cat Senses ...): their effects need the owner's numbers. Splint, Sutures and Healing Kit (no mechanics written).
