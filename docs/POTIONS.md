# Potions: design and open topics

Status 2026-12-10:

- Built (not yet tried in Foundry): the injury causes, the potion type with its sheet, the use flow, delayed lines and followers (the sweep of foundry/effect-expiry.mjs).
- The potions of the guide are in the system compendiums (world folder name of the import: Lektvary 2.0); the data equals the guide.
- Not built: converting the gear consumables of a world that already has characters with them. The potions and their recipes are saved to the system compendiums by the third button of the macro (needs the GM; close the world afterwards).
- Checked against the guide: Snížek and Vyklidňovač act at once, Sněžný šleh has a follower (+10 fatigue until sleep), Štěně sleeps.
- Open: no amounts in the guide for Nanervník, Slídil, Pijan; Opium has Vitality +10 not in the text; Metriksonion after-effect is a chat note; drunk poisons now run the test card (see "Checked against the guide"), converting the guide into potions (see "Converting the guide"), and everything under "To talk about later".
- Effects are the lines: each Active Effect on a potion with flags.potionTarget is a line for that target; the toxicity effect belongs to no target.

Agreed 2026-12-10 with Karolina, from the "Průvodce lektvary 3" guide (148 non-ingredient products). The guide file: `~/Downloads/Scarmark_Průvodce lektvary 3.html` (data in the `DATA` const: products, skills, recipes).

## Injury causes

`INJURY_CAUSES` = blunt, edged, piercing, fire, poison ("otrava"), disease ("choroba"). The injury item's `aspect` and the wound filters use it. `DAMAGE_ASPECTS` (weapons, armor, mannequin) stays as it was. Later: the injury dialog looks different per cause.

## Poisonings are injuries

Both ways of being poisoned give the same thing: one injury item per poison, named "Otrava: <poison>" (no "(ústy)" or "(v boji)"; a grade stays: "Otrava: Čaropal II"), cause poison, with its own Wound Level, healing days and symptom effect (the effect passes to the character, as on a trait).

- **Swallowed:** the injury is put on the character (by hand, or by an apply-injury action with the cause poison).
- **A coated weapon (poison or animal venom): the toxicity of the poison rides on the "nese jed" effect (flag `onHitToxicity`, {value, name}) and goes on the target when its test is rolled (the wound got through armor), before the roll so it weighs on the Vitality test, and a failure then poisons with the injury; the effect is the same Vitality effect a drinker gets; the one who coats the blade gets none.**
- **A coated weapon, in detail:** the weapon carries the effect "nese jed: <poison>" (10 rounds, one charge, `onHit`). When the weapon wounds through armor the strike card offers the target the Vitality test; on a failure `rollOnHit` copies the poison's injury onto the target (`putOn` in helpers/combat/poison.mjs, with `copyLibraryItem`). The on-hit flag `onHitEffect` holds the uuid of that injury item; an old weapon poison that still holds the uuid of an effect (a "je otráven: <poison> (v boji)" of the compendium poisonings-combat) puts that effect on as before. One injury per poison: a target that already carries a copy of the same injury (told by `_stats.compendiumSource`, which a copy made by a failed test, or dragged from the compendium, keeps) is left as it is and its time is not renewed; a different poison is another injury.
- **The numbers were already the same:** the combat effect only simulated the level with `mods.injury` (+1, +2) and had the same stat changes and the same duration as the symptom effect of the injury; a wound of level 1 heals in 1 day and level 2 in 3, the durations of the effects. The old effects stay in their compendium, unused.
- **Čaropal I-III, Nepamatováček I-III, Tabula rasa, Psycheum:** Wound Level 0, so nothing heals and no level counts. Čaropal's symptom effect (Duchaplnost 0 for 1, 6, 12 hours) has the flag "removes its item", so the injury goes when the effect runs out; the others have no time (they last until an antidote) and the injury stays until it is taken off.
- **Where they live:** the poison injuries are in the compendium Otravy (`scarmark.otravy`, moved out of Alchymie on 2026-12-11, same ids, kind poison on every one), the diseases in Choroby (`scarmark.choroby`, made from the effects of Nemoci with the Nákaza text in the field `contagion`; a disease with no Wound Level change in its effect, Nepříjemná vyrážka, has level 0). The links of the weapon poisons in `weapon-effects` point at `otravy`; a weapon poison of the world that still points at `alchemy` is fixed by the macro below.
- **Data:** the one-off conversion (its script is removed; the packs hold the result): dropped " (ústy)" from the items and their effects, sets Čaropal to level 0 with the flag, and points each "nese jed" effect at the injury.
- **Animal venom:** the same: "nese zvířecí jed (WL n)" gives the injury "Zvířecí otrava (WL n)" (their names stay; Wound Level 1, 3, 5 with -10, -30, -50 on combat and physical skills; the level 1 venom, "until the end of the fight", is now an injury that heals in a day, where the old effect had no end).

## The potion item type

- Fields (data/item-potion.mjs): `kind` (potion, poison, narcotic, drink, pyrotechnic; the guide's categories, a label only), quantity, weight, value, carried, container, `consumable` (always true), `toxicity`, description, notes, `personNote` (said in the chat when used on a person; the sheet calls it "Popisek při použití"), `tags`. Since 2026-12-11 a potion has no `actions` (what it does is its lines; the old list is dropped when the item loads). A potion has no `uses`: a dose is one of the stack.
- What a kind can be used on (`POTION_KIND_TARGETS`, rules/potions.mjs `kindAllowsTarget`): Lektvar a creature, a wound, armor; Jed a creature, a weapon (coat the blade); Narkotikum and Nápoj a creature; Pyrotechnika anything. The sheet greys out the other ticks and shows them unticked; a tick left from another kind is kept but never offered when the potion is used.
- `targets`: one tick per kind of target: creature (one "living creature" tick; the humanoid/animal split comes later, until then the person note), weapon, armor, wound (no potion of the guide is used on a piece of gear, so there is no gear target). The lines are not stored in `targets`: they are the potion's Active Effects, each with `flags.scarmark.potionTarget`. A potion for a wound also has `woundCauses` (several; none = any wound), `woundMinLevel` and `woundMaxLevel`; the sheet edits the causes as chips with a dropdown.
- A line: name, img, stat (a key of that kind's stat list) with type (add, multiply, set) and value, or text only (no stat: a named effect the GM adjudicates), duration (seconds, rounds, permanent), `delay` (the line starts later: staged poisons), tags, and one follower `onEnd` (a message, or one effect with its own duration, on the same target).
- The effects live on the potion, not in the library (no syncing). A line can start as a copy of a library effect (the Add link of a target opens the effect menu: a blank effect or a library effect); the copy becomes a line of that target and is the potion's own from then on (the potion Effects tab has no Update from library link).
- Toxicity stays a number: it makes a Vitality effect of its own (3 hours by default). It is exempt from "one of a kind": two potions lower Vitality twice.

## Use flow

pick the kind (when several are ticked) -> pick the target -> duplicate check -> apply -> spend one dose -> chat.

- Target, a creature: always asked, in one list: your own character first, then every creature whose token stands next to your own (`POTION_REACH_SQUARES`, 1: touching, diagonals too; `nearbyCreatures`).
- Target, a weapon: only one that cuts or stabs (`POTION_COATABLE_ASPECTS`), is equipped and is not a part of the body (`coatableWeapon`).
- A closed dialog, no item of the kind, or a wound that does not match: stop, nothing spent.

Every step is one picker (helpers/potion-dialog.mjs; the "who gets it" step is `pickCreatureNear` of helpers/creature-pick.mjs, which item actions use too): the potion on top (picture, name, kind, toxicity), the question, then the choices as rows with a picture.

The lines and the toxicity go on a creature the user does not own (another player's character, an NPC) through the active GM (query `potionApply`); with no GM online the use stops before the dose is spent.

The chat gets one card per use (view/potion-card.mjs, helpers/potion.mjs postPotionCard), in this order:

- the lead line by target (takes, gives to another creature, coats a weapon, treats an armor or a wound)
- the fight over a poured potion
- a repeat dose
- each line that took hold, with what it changes and how long it lasts (or that it acted at once, or when it starts)
- the toxicity put on now and on whom
- what a coated blade carries
- the note for a person
- for a swallowed poison, per test who rolls what and the Roll button

A spilled dose has only the lead and the fight. The rolls of the fight stay the own cards of each side.

- Duplicate: when the target already has an effect of this potion, or (a wound) the potion already changed it at once (the wound keeps the potion's key in `flags.scarmark.potionsApplied`: a line that changes a wound at once leaves no effect to find), ask "do you really want to drink another X? You are already under the effect of one". Cancel: nothing spent. Yes: the dose is spent, only the toxicity is applied, the lines are skipped.
- Every line is unique by potion + line (no checkbox). Tags decide the rest (existing effect tag grades: poison-mild < poison-strong < poison-fatal).
- Poisons use the existing tags (poison-mild, poison-strong, poison-fatal; parent poison); an antidote removes by tag.

## Pouring a potion into another creature

A potion for a creature is used on "myself" or on another creature (one standing next to your token). When another creature is picked and it can resist (not unconscious, asleep or dead: statuses in `POTION_NO_RESIST_STATUSES`), its player gets a dialog "<giver> se do tebe snaží nalít lektvar. Bránit se?" (the user query `potionResist`, helpers/potion-resist.mjs).

- Who answers: an online player who owns the creature; an NPC, or one with no player online, is answered by the active GM. The question is asked even when the same user plays both sides (then on that client). When nobody answers in three minutes, nobody fights.
- "No": the potion goes in as usual.
- "Yes": each rolls Unarmed Combat on their own client, with their own modifier dialog and roll card (the player's client rolls for the creature and sends the result back). The rule is the rule of every attack (`resistWinner` uses `resolveOutcome`): the giver wins only with a success strictly better than the other's result; a tie or a failure goes to the one who resists.
- Closing the giver's dialog stops everything (nothing spent); closing the other player's counts as not fighting.
- A giver who wins pours the potion in; a giver who loses spills it: the dose is spent and nothing is applied, toxicity included.

## Converting the guide

- 71 of the 148 products have an empty `changes` list: the effect is only text in the guide, not a missing system feature. `system.mods.move` and the roll scopes (dodge...) exist, so "Move 0, Dodge 10" are ordinary lines; night vision, underwater breathing are text-only named effects. When converting, decide per product which lines are stat changes and which are text.
- 25 families have grades I, II, III (about 75 products): generate from one row with a script.
- Not potions: the inks, the tools (Pomůcka), Tabák, Černý prach: gear.
- Poison tag mapping (Újma 1-3 / 4-5 to mild / strong / fatal): to be decided later.

## Checked against the guide (2026-12-12)

The alchemy pack was compared with Scarmark_Průvodce lektvary 3.html: toxicity, price, weight, kind and every numeric line match; each line was also run through the derived stats to see it takes effect. Fixed:

- Drunk poisons: the 18 poisons with an Otrava injury get a creature line (named "Zkouška proti jedu (<poison>)"; the effect of its injury is "<injury> (příznaky)"; `onHitTest` Vitality, `onHitEffect` the injury in scarmark.otravy). Swallowed, they post the same test button as a poisoned blade (`isPoisonTestLine`, `doseTests`): the toxicity goes on at the dose, then the Vitality roll, a failure puts the injury on.
- Pain relief is graded: tags painkiller-mild (Makové mléko) < painkiller-strong (Nesmrtelník) < painkiller-strongest (Opium), parent painkiller. A stronger dose removes a weaker one; a weaker one after a stronger does not take hold (`outrankingEffect`, warning `Effect.outranked`). The same goes for the poison grades.
- Čaropal I-III: `system.resources.spiritCapacity` override 0 (the pool, not the attribute).
- Zbožník I-III: one change per religion skill (religions are separate skills; "Religion" matched nothing).
- Štěně: status sleeping, incoming melee +30, Move set to 0.
- Hořeruš: a wound potion for diseases, the level goes down by 1 at once. Tekutý obvaz: a wound potion for any cause, heavy bleeding stops at once.
- A wound potion's toxicity goes on the one who owns the wound.
- Every dose with toxicity is followed by a Vitality test on the card (`doseTests`), rolled by the one who took it (for a wound potion the one who has the wound): a poison's own test (a failure puts its injury on), or for any other potion a test against its toxicity, whose failure is a potion poisoning ("otrava z lektvarů", `POTION_POISONING_EFFECT` in config/potions.mjs). Open: the potion poisoning is not made yet; while the setting is empty a failure only says so in the chat. Once its injury exists (in scarmark.otravy), put its uuid there.
- Vyklidňovač took no Nerves away: an immediate effect could not rewrite `system.resources.stress` (rules/rewrite.mjs). Now it can.

Left for the GM (open):

- Cures: Purificator minor / maior, Ránopán, Lapiduch, Spasitel, Vyhnívač, Laudánum, Hořká sůl remove nothing on their own.
- Nanervník: the WIL bonus has no amount in the guide.
- Hladimír, Dějestrůjce: healing after 24 hours. Hořeruš: once per 24 hours.
- Sněžný šleh: the follower lasts "until sleep" and is not removed by itself.
- Played out by the GM (the line changes no stat; the card says what it does from the line's description): Vetměkuk (night vision), Žabikuch (breathing under water), Pavoučník, Šturmovník, Ekvus, Haluvěr, Čarovné houby and Gobliní lektvar (random tables), Feromium, Mutagen, Jedubába, Detektor, Lux perpetua, Ohňolam (its protection is the armor "Ohňolam (Ochrana)"), Vědmák (halves toxicity), Metriksonion, Dějestrůjcovo mrknutí, Vyklidňovač's apathy; no amount in the guide: Pijan, Slídil, Přísežník; Čáromil (refills the spirit pool: an immediate effect cannot rewrite the pool).
- Poisonings that are only their wound (the rest is played out): Krvesaj (all wounds reopen), Exhibicionista, Stihománium, Nepamatováček I-III, Psycheum, Tabula rasa. Esmeralda puts on the status blind.
- The packs are the source of the potion data.

## To talk about later

- Wounds: the extra wound stats (heal days, cooldown "once per 24 hours", selection modes: player picks / the worst / all).
- Area items (smoke, explosions, Lux perpetua): treated as "past" for now.
- Rules that act on other potions (Vědmák halves toxicity, Ránopán removes hangover, Anderson vs Kočkodan).
- Random and composite potions (Gobliní lektvar, Čarovné houby, base potions Feromium / Mutagen / Jedubába, traits added by poisons).
- Weapon poison details: 10 rounds, only on a bloody wound, one resist roll per application with the toxicity penalty, immunity to the end of the fight.
- Species-specific effects (Ekvus on horses): the humanoid/animal split.
- Ohňolam: protection on the person or on the worn armor?
- Open question: Anderson and Kočkodan "do not combine".
- Poison tag mapping and the injury dialog per cause.
