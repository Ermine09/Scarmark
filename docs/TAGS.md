# Tags of items

What a tag is, how the workbench uses it and how to change the vocabulary. Code: `module/rules/tags.mjs` (vocabulary, parents, measured substances, row matching), `module/rules/crafting.mjs` (workbench matching), `module/rules/measured.mjs` (amounts in kg), `module/rules/parts.mjs` (parts of a destroyed item). Tests: `tests/tags.test.mjs`, `tests/crafting-rules.test.mjs`, `tests/parts-rules.test.mjs`, `tests/measured.test.mjs`. The tags of the library are already assigned; this document is the rule for new items.

## What a tag does

| Job | Effect in the workbench |
|---|---|
| Crafting | An ingredient or tool of a formula is a tag plus a quantity; any item with the tag (or a child of it) serves. A torch asks for `fuel`, so pitch, tallow, beeswax or lamp oil serve. |
| Breaking up | The workbench finds the items that can be broken up into a missing tag (stored parts that carry it). |
| Measuring | A few substances are weighed in kg instead of counted. |

Tags are free text: the vocabulary is a guide for the library and the sheets, not a limit. Weapons, armor and containers have no tags of their own (a Knife weapon is not a tool); an item with parts carries the tags on its parts.

On a gear item the Parts tab shows the tags as chips: + opens a menu of the vocabulary (general tags last), the cross takes one off. The Parts tab is GM-only (`GM_ONLY` in `sheets/item-gear-sheet.mjs`).

## Writing a tag

- A stored tag is trimmed and lower case; spaces and dashes become single dashes ("Iron  Ore" is `iron-ore`): `normalizeTag`.
- A text field of tags is split at commas and semicolons, normalized, blanks and repeats dropped: `parseTags` (`tagsText` is the way back).
- A formula row is written with `+` between tags (`cloth+strip`, shown "cloth + strip"): the item must have all of them. Commas and semicolons typed are stored as `+`: `tagSpec`, `normalizeSpec`, `specLabel`.
- A row may offer alternatives with `|` (`cloth+scrap|cloth+strip`, shown "cloth + scrap | cloth + strip"): an item serves it when it fits any one alternative (`specAlternatives`, `hasSpec`). Typed in the tag field of the row; the tag menu adds a tag to the last alternative.

## Rules for tagging an item

- At most 3 tags, usually 2: a material and a component, or one substance.
- Singular English nouns, one word each. Do not tag what the item type already says (a sword needs no "weapon") or quality and grade.
- Say what the item is and nothing else; never tag it with something it is not so that a recipe takes it (tallow is `fat`, not `wax`). The parents say what else it counts as.
- A general tag (`fuel`, `metal`, `liquid` ...) is stored only when no specific tag fits.
- A combination of two ideas is a row with `+` (`liquid+fuel`), never a new tag.
- Raw ingredients: one substance tag, and a material tag only when one applies. The parts of a destroyed item get a material and a component (an axe gives `steel` + `head` and `wood` + `handle`).
- Armor materials: mail, plate, scales and lamellar are `iron` (common) or `steel` (good); padded, quilted and wool are `cloth`; fur and pelt are `hide`.
- Coins: every currency piece is `coin`; a coin of a known metal also gets that metal (Gold (piece): gold, coin). The coins of the currencies pack have only `coin`.
- Examples: Steel Shard: steel, scrap. Leather Armor Scrap: leather, scrap. Rope, hemp: rope. Iron Filings: iron, powder. Mercury: reagent. Lamp Oil: oil. Soap: no tag (it is no fuel).

## Vocabulary

`TAG_VOCABULARY` in `rules/tags.mjs`:

| Axis | Tags |
|---|---|
| Material | wood, bone, stone, clay, glass, cloth, leather, hide, paper, iron, steel, meteorite, bronze, copper, lead, silver, gold, feather, hair |
| Component | blade, handle, head, string, rope, plate, fitting, strip, scrap, coin, link, scale, stuffing, lens, hook, needle, arrowhead, bolthead, shaft, spring, jaws, bead, ring, thread |
| Tool | hammer, saw, knife, shovel, pickaxe, pliers, herbalist-kit, alchemy-kit |
| Substance | herb, resin, oil, fat, wax, ash, powder, reagent, ore, venom, mineral, fibre, tinder |

Meaning of the less obvious ones:

| Tag | Meaning |
|---|---|
| string | twine, bowstring, sinew, wick |
| rope | hemp rope, cord; counts as string too; thread is a tag of its own and does not |
| fitting | nails, rivets, buckles |
| strip | a strip of leather or cloth |
| scrap | leftovers of any material |
| link | a ring of mail, a link of a chain |
| scale | a scale or lamella of hide |
| stuffing | padding |
| shaft | the thin shaft of an arrow or bolt (handle is the grip) |
| jaws | the jaws of a trap |
| bead | a bead of a string of beads (a rosary, a necklace) |
| ring | the band of a ring |
| thread | a bundle of thread or hair that is spun, sewn or braided into something: Nitě, Vlasy, Koňská žíně, Žíně jednorožce; counted as a bundle (2x Nitě is two bundles, never two single threads); not a string or a rope |
| hair | the material of Vlasy, Koňská žíně and Žíně jednorožce (organic); they carry thread as well, so a row can ask for `hair+thread` |
| needle | also a tool, listed as a component |
| herbalist-kit | the herbalist kit (Bylinkářská sada): the tool of the formulas of tier I, potions brewed in water and ointments. Two words on purpose: the formulas of the alchemy library already ask for this exact tag |
| alchemy-kit | the alchemist kit (Alchymistická sada): the tool of every other alchemy formula, and it also counts for the herbalist formulas by owning both tags (an alchemist kit carries herbalist-kit and alchemy-kit) |
| mineral | gems, crystals, stones that are not ore |
| fibre | hemp, flax |
| handle | the only tag for grips and hafts ("haft" appears only in part names) |

## Parents and general tags

A tag also counts as its parents, so a formula can ask for "any metal". Parents are worked out when the bench is matched (`expandTags`) and never stored. `TAG_PARENTS`:

| Tag | Also counts as |
|---|---|
| iron, steel, meteorite, bronze, copper, lead, silver, gold | metal |
| wood, bone, hide, leather, feather, hair | organic |
| stone, clay, glass | mineral |
| arrowhead, bolthead | head |
| oil | liquid, fuel |
| fat, wax, resin | solid, fuel |
| rope | string |

- General tags are the parents that are no vocabulary tag: `metal`, `organic`, `fuel`, `liquid`, `solid` (`generalTags`); the add menu lists them apart.
- The Parts tab shows the parents an item does not store as faded chips (`derivedTags`).
- `mineral` is both a vocabulary tag (gems) and the parent of stone, clay and glass; a formula asking for `mineral` is served by either.
- A row asks for `liquid+fuel` or `solid+fuel` to be specific. The exact tag is not preferred over the parent; the items with the fewest own tags are spent first.
- A vocabulary tag without a parent is listed in `NO_PARENT` in `tests/tags.test.mjs`; the test fails for a vocabulary tag that is in neither `TAG_PARENTS` nor `NO_PARENT`.

## Rows of a formula

A formula (item type formula) has an ingredients list and a tools list; a row is a tag spec and a quantity.

| Row | Served by |
|---|---|
| One tag | an item with the tag or a child of it |
| Several tags (`cloth+strip`) | an item with all of them (`hasSpec`); a scrap of cloth (`cloth`, `scrap`) does not serve a rag |
| A named item (`item`) | only an item of that name (case ignored); the tag field may be empty or add tags the item must also have |
| Empty | nothing |

- Matching: `matchIngredients`, `matchTools`, `matchFormula`, `breakSources` in `rules/crafting.mjs`; `ingredientOffers` lists the items that can serve each row. One unit serves one row; among the items that serve a row, those with the fewest own tags are spent first.
- Adding a row (formula sheet, Add tag / Add item): a menu with a search field listing the vocabulary by axis (tools first for a tool row), the library tags outside the vocabulary and the library items by compendium.
  - A tag makes a row of 1 (0.1 kg for a measured substance or `fuel`); an item makes a named row; the first entry makes a blank row to type in.
  - A click on the tag field of a row opens the menu to add or take off a tag (one always stays) or to name an item; the field can always be typed in.
- Counted rows are a number of items; measured rows are kilograms.

## Measured amounts

Weighed substances: `MEASURED_TAGS` in `rules/tags.mjs` (a private const): oil, fat, wax, resin, powder, herb, ash, fibre, tinder, reagent, venom. Counted on purpose: ore, mineral, every material and component, ingots, gems, cloth, strips, strings. No stored field: the tag decides.

- Lump: an item with a measured tag has quantity 1, its weight is the amount in kg and its value is the value of the whole lump. An old stack of units is the same amount (quantity x weight) and becomes one lump the first time an amount is taken (`afterTaking`).
- Measured row: a row asking for a measured substance, or `fuel`, asks for kilograms (`isMeasuredRow`). It takes the amount from the lumps that serve it and leaves the rest; a counted item never serves a measured row and a lump never a counted one. The workbench says "0.1 kg wax" and "You have: 0.4 kg tallow".
- Spending: a lump of 0.3 kg giving 0.05 kg becomes 0.25 kg and its value drops in proportion; at nothing left the item is deleted.
- Merging: lumps of one kind merge by amount (triple click on the row, and automatically when a destroyed item gives a measured part to a character who holds a lump of it). Splitting halves the amount.
- Parts: the quantity of a measured part (Parts tab) is its amount in kg (a candle gives 0.045 kg tallow and a 0.005 kg wick). Undo of a destroy takes the amount out of the lump again.
- Amounts are rounded to 4 decimals (`roundAmount`).

## Parts

- A gear item's `parts` list (name, way of destroying, quantity; one button per way) says what it falls into; destroying deletes it and creates the parts on the character (`partItemData`).
- A part keeps a snapshot of the library item it was added from: `source` is its uuid and the data is in `partData` by part id, so the tags of a part are those of its source. A composite item (axe, hammer, kit) carries no tags of its own except a tool tag; its parts are tagged generic items. Weapons and armor have no parts field.
- The compendium "Parts & materials" (`packs/parts`, in `system.json`) holds about 110 generic parts and materials, each with a material and a component tag: heads, blades, hafts, plates, fittings, strings, strips, scraps, polearm and spear parts, ammunition, bow and crossbow parts, melee extras, shield parts, armor parts, container parts and raw bits (stick, needle, fish hook, pitch, hide glue, beeswax, tallow, flint, wool, ingots).
- Iron is the cheap common metal (nails, fittings, buckles, chains, plain plates); steel is for what is edged or hardened (blades, heads, lockpicks, razors, good plates and armor). A part is "Iron X" or "Steel X" by that rule; both count as `metal`.
- Add a part to an item: item, Parts tab, Add, pick the part from the library, set the way (empty for the plain Destroy) and the quantity.
- Add a generic part to the library: add it to the library in Foundry.
- Items with parts are found for breaking up only through their parts: tag the parts, not the whole items.
- A way of destroying is the text in the part's `type` ("" is the plain Destroy).
  - The library uses two besides it: **Roztrhat** (rip: a panel into strips) and **Rozplést** (unknit: a strip or a string into what it is made of).
  - A part that is itself made of parts is a normal part with its own parts list, so a way can lead on to another (panel, strips, fibre).
- Thread is the tag `thread` (the item is Nitě, a bundle of thread tagged `cloth` and `thread`, so a row can ask for `cloth+thread`; Vlasy, Koňská žíně and Žíně jednorožce carry it too):
  - Formulas ask for it by tag, so any of them serves.
  - The parts are bundles, never single threads or hairs, so "2x Nitě" in a bowstring is two bundles. A rope or a string does not count as thread.
  - A string is unknit into thread, a strip of cloth into cloth fibre (`cloth`, `fibre`, weighed).

| Item | Way | Gives |
|---|---|---|
| Cloth panel | Roztrhat | 4 Cloth strip |
| Leather panel | Roztrhat | 4 Leather strip |
| Piece of Cloth, White Veil | Roztrhat | 1 Cloth strip |
| Cloth strip | Rozplést | 0.05 kg Cloth fibre |
| Cloth scrap | Rozplést | 0.1 kg Cloth fibre |
| Bandage | Rozplést | 0.05 kg Cloth fibre |
| Rope, hemp (50 ft) | Rozplést | 15 Twine |
| Cord | Rozplést | 3 Twine |
| Twine, String (10 fts) | Rozplést | 3 Thread |
| Bowstring, Fishing line | Rozplést | 2 Thread |
| Lacing | Rozplést | 1 Leather strip |
| Thread | Rozplést | 0.01 kg Hemp fibre |
| Wick | Rozplést | 1 Thread |
| Leather sac | Roztrhat | 2 Leather panel |
| Waterskin | Destroy | Leather sac, Cord |
| Trophy (Pelt) | Destroy | Fur pelt |
| Leather bags and cases (Backpack, Pouches, Purse, Saddlebags, Bandolier, Quiver, Bolt Case, Scroll Case, Map Case) | Roztrhat | Leather panel and/or strips, Iron buckle |
| Sack | Roztrhat | Cloth panel |
| Small Chest, Valuables Small Chest | Destroy | Wooden planks, iron fittings or plate, Nails |
| Barrel | Destroy | 8 Wooden plank, 2 Iron hoops |
| Prayer Beads | Destroy | 10 Bead, 1 Thread |
| Jewelry | Destroy | Silver band, 2 Small gem |
| Signet Ring | Destroy | Gold band |
| Holy symbols, Walking Staff (luxury) | Destroy | Wooden plank and Cord, or Silver (piece), or Long wooden shaft and Silver (piece) |
| Spectacles, Spyglass, Hourglass, Compass, Astrolabe, Sun-dial | Destroy | glass (lenses, shards) with iron, bronze, wood or leather parts |
| Crowbar, Horseshoe, Caltrops, Steel mirror | Destroy | Iron bar, Iron fittings, 5 Iron spike, Steel plate |
| Sutures, Ink & quill, Wax & Seal | Destroy | Needle and Thread, Fletching and Ink, Beeswax and Stick |
| Scrolls, maps, Bond, pictures | Destroy | 1 Parchment page (the ink and the magic are not parts) |
| Card decks | Destroy | 10 Parchment page |
| Grimoire, Ancient Tome | Destroy | 20 Parchment page, Leather panel, Thread |
| Trophy (Animal) | Destroy | Fur pelt |
| Vials (Frost, Smoke, Blood) | Destroy | Glass shard |

### Value and weight of the parts

What a destroyed item gives never adds up to more than the item. The snapshot of each part (`partData`) is set so that:

- **Value is a whole number, everywhere:** a decimal value is always rounded down (a value of 4.35 is 4, 0.87 is 0). The rule is `wholeValue` (`rules/measured.mjs`), the schema field `valueField` (`data/shared-fields.mjs`) applies it to every item when the data is cleaned, and the snapshots in the packs (`partData`, `resultData`) hold whole numbers only (checked by a scan of all packs for a non-whole `system.value`).
- **Value:** the value of the item is shared among its parts in proportion to their library values, rounded down to a whole number for each part (a measured part carries the value of the whole lump of its snapshot, scaled by `partItemData`). The parts of a way add up to the value of the item, minus what rounding loses. A sword of 200 with a blade (30) and a haft (2) gives a blade of 187 and a haft of 12; the same sword at 1000 gives 937 and 62.
- **Weight:** when the library weights of the parts add up to more than the item weighs, they are scaled down in proportion (the Razor of 0.025 kg gives a blade of 0.0175 kg); never scaled up. A measured part (wax, tallow, ink, tinder) keeps its amount in kg, and the counted parts are scaled to what is left of the item's weight (the Candle of 0.05 kg gives 0.045 kg of tallow and a Wick of 0.005 kg).
- A part that has parts of its own carries them in its snapshot, scaled by what it was given (a Twine out of a Rope is worth a share of the Rope, and its Threads a share of that).
- The snapshots are data: after changing the value or weight of an item, or its parts, they have to be worked out again (by a one-off script over the packs, which the repo does not keep). Cheap items give parts worth nothing (a Candle of 1 gives a Wick of 0).

Weights follow each other: a Twine is 3 Thread, a Cord is 3 Twine, a 50 ft rope is 5 Cords (15 Twine).

## Several sets and the own-way tab

- The number field next to the Outline roll-down (1 to 99, `CRAFT_MAX_COUNT`) makes several sets: the help asks that many times as much (a tool is still one), the bench asks for one set only, and each set is its own craft test and takes its own ingredients of the same kind from the rest of the inventory (`craftableSets`, `craftableBatch`, `scaledRows`).
- The own-way tab is a free bench: stacks of completely the same properties are one line, a weighed item may be put in part (kg), and the request to the GM lists what was put (`benchLines`, `spreadOver`).

## Tools in a formula

A formula has a Tools list next to its ingredients. A tool is a tag like an ingredient, held on the workbench and never spent. A tool row has the tag, a bonus or penalty and "Required".

- Required: the formula is not covered without the tool ("You lack a required tool").
- Not required: the formula works without it; when the tool is on the bench its bonus is added to the target of the craft test. Only a formula that rolls a skill (handicraft, alchemy) uses the bonus; an everyday formula rolls nothing.
- Several tools add up. One unit serves one tool row, and a unit an ingredient takes is not a tool. A parent tag counts (a tool row "metal" is served by a steel item).
- Picking a formula shows a slot for each ingredient and tool on an empty bench: add items with the + roll-down of a slot or by dropping them. A failed craft never spends a tool.
- Hammer, Saw, Shovel, Garden Shovel, Pickaxe, Arrowhead Pliers and the Utility knife (Parts compendium) are tagged as tools.

Example, Fishing rod (handicraft): ingredients handle, string, hook; tools knife (+10, not required), needle (required).

## Starter formulas

`packs/formulas` holds the daily-use recipes and the chains of thread and cloth:

| Formula | Ingredients (tools) |
|---|---|
| Torch | handle + (cloth+scrap or cloth+strip) + 0.05 kg fuel |
| Arrow, Bolt | shaft + arrowhead (bolthead) + feather + string (tool knife +10) |
| Snare | string + 2 handle (knife +10) |
| Deadfall | 2 handle + string + stone (knife +10) |
| Beartrap | 2 metal+plate + spring + link + fitting (hammer +10, required; difficulty -10) |
| Fishing rod | handle + string + hook (knife +10, needle required) |
| Sling | strip + string |
| Candle | string + 0.045 kg solid+fuel |
| Doll | 2 cloth+scrap + cloth+stuffing |
| Garrote | string + 2 handle (knife +10) |
| Walking staff | wood+handle + iron+fitting (knife +10) |
| Lantern | metal+plate + lens + string (tool hammer +10) |
| Lead bullet | lead (element fire) |
| Weave thread | 0.03 kg fibre (gives 3 Thread) |
| Twist twine | 3 Thread (gives Twine) |
| Braid cord | 3 Twine (gives Cord; handicraft) |
| Braid hemp rope | 15 Twine (gives Rope, hemp (50 ft); handicraft) |
| Spin bowstring, Spin fishing line | 2 Thread |
| Make wick | 1 Thread |
| Sew cloth panel, Sew leather panel | 4 strips + 1 Thread (tool needle, required) |
| Bedroll | 2 cloth+plate + cloth+stuffing + 2 Thread (needle, required) |
| Tent | 2 cloth+plate + 3 wood+handle + 2 rope + 2 Thread (needle, required) |
| Rope ladder | 2 rope + 4 wood+handle (knife +10) |

Thread is asked for by tag, Twine (in Braid cord and Braid hemp rope) by name. A cloth strip is not woven back from fibre: that needs a loom, which the library has no tool for.

## Conditions and breaking up

A condition (code name: element, label Podmínky) is something a craft needs but nobody carries or spends: Fire, Water, Light, Dark (`CRAFT_ELEMENTS` in `config/crafting.mjs`). A formula lists the conditions it needs in its Conditions box (`atHand`); the player ticks the ones they have in the workbench, the chat card says what was claimed and the GM reviews it (honest-player rule: nothing checks that a fire burns).

Picking a formula shows what the inventory has, what is missing and the items that can be broken up into the missing tag (stored parts carrying the tag, or a tag with it as a parent). Break up destroys the item the way the button names: an item with several ways has a button for every way that gives the tag, each saying everything that way gives. The parts land in the inventory and the help is drawn again.

## Tags of effects

An effect has its own tags too (the chips of its sheet, `flags.scarmark.tags`; `effectTags` in `rules/effect-flags.mjs`). They are not item tags: no recipe uses them.

They work like item tags: the + button opens the vocabulary by axis (the general tags last), the cross takes a tag off, the faded chips are what the effect counts as without storing it (the parents of its tags and its statuses).

A remove action names one ("By tag" in its roll-down, stored as `tag:poison` in its `effect` field) and takes off every effect of the target that counts as it, also the ones passed down by an injury or an affliction trait (then the item is deleted: a cure ends the sickness itself).

The statuses of an effect count as its tags, so a cure that names `unconscious` finds the status the token HUD put on.

Vocabulary and parents are `EFFECT_TAG_VOCABULARY` and `EFFECT_TAG_PARENTS` in `config/effect-tags.mjs` (the shown names are `SCARMARK.EffectTag.<tag>`, the axes `SCARMARK.EffectTagGroup.<axis>`). A tag counts as its parents, never as its children, so a cure of a parent takes off all its children and a cure of a child only that one.

| Axis | Tags |
|---|---|
| Source | potion, narcotic, perfume, alcohol, drink, meal, weapon-poison |
| Ailment | poison-mild, poison-strong, poison-fatal, illness, infection, plague, hangover |
| State | fear, shock, nerves, blind, sleeping, unconscious, combat |
| Other | grooming, bait, repair, until-sleep |

| Tag | Also counts as | Cure |
|---|---|---|
| poison-mild, poison-strong, poison-fatal | poison | Purificator minor takes off poison-mild, Purificator maior also poison-strong, nothing takes off poison-fatal (Královrah) |
| illness, infection, plague | disease | Laudánum takes off illness and infection (not plague), Vyhnívač takes off infection |
| fear, shock, nerves | mental | |
| sleeping | unconscious | Hořká sůl and Lapiduch take off unconscious, so also sleeping |
| perfume | grooming | |
| hangover | | Ránopán |
| until-sleep | | the "go to sleep" action takes off everything with it |

The general tags (poison, disease, mental) are stored only when no specific tag fits.

## Adding or changing a tag

1. Add the tag to the right axis of `TAG_VOCABULARY` in `rules/tags.mjs` (singular, lower case, one word).
2. In the same change put it under its parents in `TAG_PARENTS`, or list it in `NO_PARENT` (`tests/tags.test.mjs`).
3. A weighed substance goes into `MEASURED_TAGS`: every item with the tag then becomes a lump and every row asking for it asks for kilograms, so check pack data and formulas first.
4. Update the tables above.
5. Change `packs/` data only with Foundry closed and a backup of `packs/`; use a script with a dry run first that writes only with `--write` (reads packs with `classic-level`; a second run must report 0 records).
6. A renamed tag also needs the formula rows (`ingredients[].tag`, `tools[].tag`) and the `partData` snapshots migrated, not only the items; refresh the `resultData` of formulas when the gear item they make changes.
7. `npm test` must pass.

## Where tags are stored

| What | Where |
|---|---|
| Tags of a gear or part item | `system.tags` (array of strings) |
| Tags of a part of an item | `system.partData[partId].system.tags` (snapshot of the source item) |
| Ingredient and tool rows | `system.ingredients[]` and `system.tools[]` of a formula, field `tag` (a spec like `cloth+strip`) |
| Result of a formula | `system.resultData` (a snapshot of the library item it makes) |
| Measured amount | no field: quantity 1 and `system.weight` in kg, with a measured tag |
| Vocabulary, parents, measured list | `rules/tags.mjs` (`TAG_VOCABULARY`, `TAG_PARENTS`, `MEASURED_TAGS`); `NO_PARENT` in `tests/tags.test.mjs` |
| Schema snapshot | `tests/schema/schemas.json` (`npm run schema:capture`) |

