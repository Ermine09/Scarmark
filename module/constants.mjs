/**
 * The string ids Scarmark stores or looks up by name: flags, settings, compendium
 * packs and user queries. They are saved in worlds (flags, settings) or called by
 * world macros (scripts/macros), so change a value only together with a migration.
 */

export const SYSTEM_ID = "scarmark";

/** The update path of a flag of the system on a document. */
export const flagPath = (key) => `flags.${SYSTEM_ID}.${key}`;

/** Where the system's Handlebars templates are served from (Foundry paths start at `systems/<id>/`). */
export const TEMPLATE_DIR = `systems/${SYSTEM_ID}/templates/`;

/** Document flags, all under the `scarmark` scope (macro request-roll.js uses its own world-scope flags). */
export const FLAGS = {
  scope: SYSTEM_ID,
  /** ActiveEffect on a consumable: the effect the system makes and keeps in step with the item's toxicity (rules/toxicity.mjs). An effect without it is the author's own and is never touched. */
  toxicityEffect: "toxicityEffect",
  /** Macro: the file (scripts/games/<file>.js) a game macro was made from by the system; the system updates a macro that has it (foundry/game-macros.mjs). */
  gameFile: "gameFile",
  /** Macro: "free" for a game in which every player bets what they like; any other value (or none) is a game with one bet the challenger sets. Set by the system on the games it makes. */
  betKind: "betKind",
  /** User: what of the challenges survives a reload (helpers/challenge-store.mjs), a JSON string of { sessions: { [id]: snapshot }, accepted: { [id]: { userId, until } }, pledges: { [tokenUuid]: pledge } }. */
  challengesState: "challengesState",
  /** User: the Gear tab layout the player chose for each character (sheets/section-layout.mjs), a JSON string of { [actorId]: { order: [section id], folded: [section id], right: [section id] } }. */
  gearLayout: "gearLayout",
  /** ActiveEffect: the name of the trap that put it on, shown as its source (the trap itself may be gone by then). */
  trapSource: "trapSource",
  /** Actor: id of the combat in which the actor rolled a critical Shock Roll (Grit). */
  shockGrit: "shockGrit",
  /** ChatMessage: the maneuver card payload ({maneuver, actorUuid, targetUuid}); older cards used flags.world.smManeuver. */
  maneuver: "maneuver",
  /** ChatMessage: the card of a character asking to climb on another ({sceneId, riderId, carrierId, mode}). */
  carry: "carry",
  /** ChatMessage: the workbench request a player sends the GM ({actorUuid, uses: [{id, quantity, name}], done: "" or the button that was pressed}). */
  craftRequest: "craftRequest",
  /** ChatMessage: the barter a player proposes to a shop ({shopUuid, characterUuid, give: {item id of the character: quantity}, take: {item id of the shop: quantity}, done: "" or "trade" or "refuse"}). */
  shopBarter: "shopBarter",
  /** ChatMessage: the bargain a player sends a shop ({shopUuid, characterUuid, userId, shopName, characterName, haggle, lines: [{basket: "buy"/"sell"/"service", id, quantity, name, list, offer}], turn: "gm" or "player" (whose answer is awaited), round, done: "" or "accept" or "refuse", used}); an accepted one fixes the offered prices for the next trade. */
  shopBargain: "shopBargain",
  /** ActiveEffect on an item: true when an "owned" action made the effect transfer to the owner (helpers/actions/effects.mjs syncOwnedEffects). */
  ownedByAction: "ownedByAction",
  /** ActiveEffect on an actor: { item, action, effect } when a "carried" action of that item put it there (helpers/actions/effects.mjs syncCarriedEffects); it goes when the item is no longer carried. */
  carriedBy: "carriedBy",
  /** ActiveEffect on an item: the uuid of the library effect it was copied from when an action picked it (helpers/actions/effects.mjs materializeActionEffects). */
  librarySource: "librarySource",
  /** ActiveEffect on an item: set when an alter action put the effect there; the value is the source it came from (the alteration compendium entry), so one source cannot alter an item twice (helpers/actions/alter.mjs). */
  improvedBy: "improvedBy",
  /** Item: { <action id>: <name> }, the name of the compendium entry that an alter or remove action of the item names by uuid. It lets the action find the entry again by name when the uuid no longer resolves (a compendium rebuilt, a world compendium replaced) (helpers/actions/entries.mjs). */
  entryNames: "entryNames",
  /** TableResult: the effects and actions attached to one result of a roll table ([{ kind: "effect"|"action", uuid, name }], rules/table-attachments.mjs). Drawing the result puts them on the one who rolls (helpers/actions/tables.mjs). */
  attached: "attached",
  /** Actor (a container on the map): the uuids of the regions made for it when it was placed; they go when it goes (foundry/drop-hooks.mjs). */
  regions: "regions",
  /** Region: the uuid of the saved region entry this region is a working copy of, while it is being edited (helpers/regions.mjs editRegionEntry). */
  editing: "editing",
  /** ActiveEffect in an alteration compendium: "repair" marks the entry that repairs the item instead of modifying it (config/actions.mjs ALTERATION_REPAIR). */
  alteration: "alteration",
  /** ActiveEffect: true when no second copy of the same effect may exist on the same item or actor (rules/effect-unique.mjs, foundry/effect-unique.mjs). */
  unique: "unique",
  /** ActiveEffect: the tags of the effect (an array of normalized tags, rules/effect-flags.mjs effectTags), such as "otrava" or "spánek". A remove action can take off every effect that carries a tag (config/effect-tags.mjs). */
  tags: "tags",
  /** ActiveEffect on an item: when it runs out, the whole item goes (an affliction trait), not only the effect (foundry/effect-expiry.mjs). */
  removeItemOnExpiry: "removeItemOnExpiry",
  /** ActiveEffect: true when the effect costs its bearer the turn (fear and panic results that "lose your action"): when the turn comes, the chat says it is lost (rules/maneuvers.mjs lostTurnReasons). Since the effects rework. */
  loseAction: "loseAction",
  /** ActiveEffect: true for an immediate effect: when applied it rewrites the stored values once (the sheet of the character, weapon or armor) and nothing stays in Effects. False or missing: ongoing, the effect is put in Effects. */
  immediate: "immediate",
  /** ActiveEffect: what the effect is about, "character", "gear", "weapon", "armor" or "wound" (config/actions.mjs EFFECT_TARGET_TYPES); the effect sheet remembers the choice. An item kind put on a character by an action goes on the item the player picks (helpers/effect-picks.mjs). */
  effectType: "effectType",
  /** ActiveEffect about a wound: the kind of wound (a key of INJURY_CAUSES) the player may pick it for; missing = any wound (helpers/effect-picks.mjs). */
  woundAspect: "woundAspect",
  /** ActiveEffect on a weapon: true when the effect fires when the weapon wounds (a poisoned blade). The strike card then offers the target a test (rules/poison.mjs). */
  onHit: "onHit",
  /** ActiveEffect with onHit: the test the target rolls, "skill:<name>" or "attribute:<key>" (rules/actions.mjs parseActionTest). */
  onHitTest: "onHitTest",
  /** ActiveEffect with onHit: the uuid of the library effect the target gets when the test fails. */
  onHitEffect: "onHitEffect",
  /** ActiveEffect with onHit: how many wounding hits the effect has left; empty means no limit. Each wound that gets through armor spends one, and the effect goes at none. */
  charges: "charges",
  /** ActiveEffect with onHit: {value, name} the toxicity of the poison the weapon carries; the target that fails the test gets it as a toxicity effect (named after the poison). */
  onHitToxicity: "onHitToxicity",
  /** Item: the stable key the rules know it by ("dodge", "buckler", "torch"), whatever its name is; empty or missing: the key is made from the English original or the name (rules/names.mjs keyOf). */
  itemKey: "key",
  /** Weapon or missile: whether it is armor-piercing; missing: told by its name (config/combat.mjs ARMOR_PIERCING_NAMES). */
  armorPiercing: "armorPiercing",
  /** Container item: the ammunition it is made for ("arrow" or "bolt"); missing: told by its name (rules/names.mjs ammoHeldBy). */
  holds: "holds",
  /** Weapon: whether it is a polearm (it goes into no container); missing: told by its note (config/maneuvers.mjs POLEARM_NOTES). */
  polearm: "polearm",
  /** Weapon (since 1.4.18): whether it has a hook (the Trip maneuver needs one); missing: no hook. */
  hook: "hook",
  /** ActiveEffect (since 1.4.18): true for a defensive stance (config/maneuvers.mjs TACTICS). */
  stance: "stance",
  /** Combat: last round for which combat Fatigue and bleeding were applied. */
  lastFatigueRound: "lastFatigueRound",
  /** Combat: id of the surprise attacker of "round 0". */
  surprise: "surprise",
  /** Token: the turn in which it last attacked (helpers/combat/turn.mjs). */
  attacked: "attacked",
  /** Token: { combat, round } remembered when it left a combat, so rejoining keeps its joined round. */
  leftCombat: "leftCombat",
  /** Combatant: the first round it fought in; missing: round 1. */
  joinedRound: "joinedRound",
  /** Injury item: world time up to which its heavy bleeding outside combat has been counted. */
  bleedStamp: "bleedStamp",
  /** Injury item: { combat, round } of the running fight in which it started bleeding heavily. */
  bleedingSince: "bleedingSince",
  /** Combat: the initiative already rolled, { [round]: { [combatantId]: total } }, so stepping back a round restores it. */
  initiativeRounds: "initiativeRounds",
  /** Actor: set when a wound was caught on the armor in a running combat; cleared when the actor's next turn starts. */
  armorCatch: "armorCatch",
  /** ActiveEffect on a potion: which target the effect is a line for ("creature", "weapon", "armor", "gear" or "wound", config/potions.mjs POTION_TARGETS). An effect of a potion without it belongs to no target (the toxicity effect). */
  potionTarget: "potionTarget",
  /** ActiveEffect a potion put on a target: the key of that potion (rules/potions.mjs potionKey), so a second dose of the same potion finds it. */
  potionSource: "potionSource",
  /** Item (a wound): the keys of the potions whose immediate lines changed it (rules/potions.mjs appliedKeys), so a second dose is a repeat although no effect is left. */
  potionsApplied: "potionsApplied",
  /** ActiveEffect (a line of a potion): minutes after the dose before the line starts; empty or 0: at once. The copy on the target is switched off and says when it starts (startsAt). */
  delayMinutes: "delayMinutes",
  /** ActiveEffect on a target (from a line with a wait): the world time at which it is switched on; the sweep of foundry/effect-expiry.mjs does it. */
  startsAt: "startsAt",
  /** ActiveEffect (a line of a potion): the id of the other effect of the potion that follows it when it ends. The follower is not put on the target with the rest. */
  followedBy: "followedBy",
  /** ActiveEffect (a line of a potion): the text the chat says when the effect ends. */
  endMessage: "endMessage",
  /** ActiveEffect (a potion's line on a target, or an effect of an item, e.g. a fish going off): the effect data of its follower (or a list of followers), kept here so the potion is not needed when it ends (helpers/potion.mjs runFollower). An item's effect with a follower starts counting when the item comes to a character (foundry/effect-expiry.mjs startsOnArrival). */
  follower: "follower",
  /** ActiveEffect: world time at which a consumed item's effect expires (see foundry/effect-expiry.mjs). */
  expireWorldTime: "expireWorldTime",
  /** Actor: the lock on a body that is being looted, { userId, sessionId, openedAt, expiresAt } (helpers/loot-gm.mjs). */
  lootLock: "lootLock",
  /** Actor (a container): true for a pile of dropped items on the map (helpers/piles.mjs). */
  pile: "pile",
  /** Actor (a trap actor, since 1.4.0): true when it was made by putting a trap on the map (helpers/trap-actors.mjs setTrap); it is deleted with its last token. A trap actor made in the sidebar has none and stays. */
  placedTrap: "placedTrap",
  /** Actor (a trap actor): the id of the user who put the trap on the map (helpers/trap-actors.mjs setTrap). The placer is also put into `knownBy` as a user entry (`User.<id>`, helpers/trap-knowledge.mjs), which the GM can take off. */
  placedBy: "placedBy",
  /** Actor (a character): the uuids of the rigged containers and items that already went off for them; and of those they know are rigged (helpers/trap-trigger.mjs inspectTrap). */
  inspectedTraps: "inspectedTraps",
  knownTraps: "knownTraps",
  /** ActiveEffect (since 1.4.0): the female form of its name; a copy on a woman is named in it (rules/effect-forms.mjs). Edited on the effect sheet of a character effect. */
  femaleName: "femaleName",
  /** ActiveEffect on an actor (since 1.4.0): the male form of its name, while the effect bears the female one (rules/effect-forms.mjs); the system keeps it. */
  maleName: "maleName",
  /** Region: the uuid of the token of the trap actor whose region it is (helpers/trap-actors.mjs); it goes and moves with that token. */
  trapToken: "trapToken",
  /** JournalEntry: the id of the historical event it is; the card of its day names it to everybody, also when only the GM may read it (foundry/history-events.mjs). */
  historicalEvent: "historicalEvent",
  /** JournalEntry (since 1.4.9): the date that makes it an event of the calendar, { year, month, day, yearly } (helpers/calendar-events.mjs); a note of Simple Calendar without it is an event by the data that module left. */
  calendarDate: "calendarDate",
  /** Scene: whether its darkness follows the time of day (helpers/world-time.mjs); never set: what SmallTime had on the scene. */
  timeDarkness: "timeDarkness",
  /** Token: patrol state ({ active, home: { x, y }, settings?, path? }): on/off, where it was switched on, its own style, its path. */
  patrol: "patrol",
  /** Actor: ticked "Hlídkuje" - the creature may patrol: it is in the list of guards, has the Hlídkování tab and a token HUD button (helpers/patrol-settings.mjs patrolEnabled). Not part of the patrol style, so copying a style does not copy it. */
  patrolEnabled: "patrolEnabled"
};

/** The journal folder of the events of the calendar. */
export const CALENDAR_FOLDER_NAME = "Calendar";

/** The calendar module the system replaced (1.4.9): its flags still hold the dates of the notes made with it, and the folder it hid them in gets a readable name. */
export const SIMPLE_CALENDAR = { id: "foundryvtt-simple-calendar-reborn", folderName: "_simple_calendar_notes_directory" };

/** World settings registered in the init hook. */
export const SETTINGS = {
  /** Hidden: true once the metric conversion has converted weights and distances. */
  metricUnits: "metricUnits",
  /** World: the wounds of this world have been moved to the six Wound Levels and healing by time; until then nothing heals by itself. */
  woundsMigrated: "woundsMigrated",
  /** Client, hidden: true while the macro toggle-hidden-description.js has the Description editor of a gear item shown under its Note. Off by default. */
  showHiddenDescription: "showHiddenDescription",
  /** World, hidden: true once the old skill items of the world were moved to the skill list (foundry/skill-migration.mjs, since 1.2.0). */
  skillsMigrated: "skillsMigrated",
  /** World, in the settings menu, on by default: while a combat runs a player moves a token of it only on its turn (foundry/turn-movement.mjs). */
  lockMovementOutOfTurn: "lockMovementOutOfTurn",
  /** Client, in the settings menu: which view the sheets are shown in, "auto" (by the device), "computer" or "mobile" (sheets/adaptive-view.mjs). */
  viewMode: "viewMode",
  /** World, hidden: the last day whose historical events were looked up ("year-month-day"), so one day is announced once (foundry/history-events.mjs). */
  historyAnnounced: "historyAnnounced",
  newsMonth: "newsMonth",
  newsTables: "newsTables",
  /** Client, hidden: the time panel of this client, { compact } (sheets/time-panel.mjs). */
  timePanel: "timePanel",
  combatPanel: "combatPanel",
  /** World, hidden: the last moves of the time the GM can undo, { moves: [{ at, from, state }] } (helpers/time-undo.mjs). */
  timeUndo: "timeUndo",
  /** World, in the settings menu: the name of the world macro folder whose script macros (and those of its subfolders) are the games of the challenges (helpers/challenges.mjs). */
  challengeFolder: "challengeFolder",
  /** World, in the settings menu: the seconds an invited player has to answer a challenge (10 to 300). */
  challengeResponseTime: "challengeResponseTime",
  /** World, in the settings menu, on by default: the patrol feature (creature/npc/animal tokens wandering on the active GM's client). */
  patrols: "patrols"
};

/** Compendium pack ids (`scarmark.<name>`, as declared in system.json). */
export const PACKS = {
  actions: `${SYSTEM_ID}.actions`,
  tables: `${SYSTEM_ID}.tables`,
  /** Saved regions: items of type region in a world compendium of the name "regions" (made the first time one is saved); the system ships none since 2026-12-30. */
  regions: `${SYSTEM_ID}.regions`
};

/** The system compendium each kind of effect is saved to first (a kind with no entry here, gear or wound, goes to character-effects) (config/actions.mjs EFFECT_TARGET_TYPES; since the effects rework). A world compendium of the same name adds to it, as for every pack. */
export const EFFECT_PACKS = {
  character: `${SYSTEM_ID}.character-effects`,
  weapon: `${SYSTEM_ID}.weapon-effects`,
  armor: `${SYSTEM_ID}.armor-effects`
};



/** User queries run on the active GM's client. */
export const QUERIES = {
  approveMove: `${SYSTEM_ID}.approveMove`,
  updateCombatItem: `${SYSTEM_ID}.updateCombatItem`,
  spendOnHitCharge: `${SYSTEM_ID}.spendOnHitCharge`,
  removeEffects: `${SYSTEM_ID}.removeEffects`,
  spendRegionBehavior: `${SYSTEM_ID}.spendRegionBehavior`,
  pauseGame: `${SYSTEM_ID}.pauseGame`,
  setCarry: `${SYSTEM_ID}.setCarry`,
  changeForm: `${SYSTEM_ID}.changeForm`,
  lootStart: `${SYSTEM_ID}.lootStart`,
  lootTake: `${SYSTEM_ID}.lootTake`,
  lootEnd: `${SYSTEM_ID}.lootEnd`,
  shopOpen: `${SYSTEM_ID}.shopOpen`,
  shopTrade: `${SYSTEM_ID}.shopTrade`,
  shopBarter: `${SYSTEM_ID}.shopBarter`,
  shopBargain: `${SYSTEM_ID}.shopBargain`,
  shopBargainAnswer: `${SYSTEM_ID}.shopBargainAnswer`,
  dropItem: `${SYSTEM_ID}.dropItem`,
  dropLight: `${SYSTEM_ID}.dropLight`,
  pileStart: `${SYSTEM_ID}.pileStart`,
  chestTake: `${SYSTEM_ID}.chestTake`,
  containerTake: `${SYSTEM_ID}.containerTake`,
  placeRegion: `${SYSTEM_ID}.placeRegion`,
  setTrap: `${SYSTEM_ID}.setTrap`,
  /** Sent to the player of a creature somebody is pouring a potion into: do they fight it? Answered by a yes or no (helpers/potion-resist.mjs). */
  potionResist: `${SYSTEM_ID}.potionResist`,
  /** Sent to the active GM: put the lines and the toxicity of a potion on a creature the user does not own (helpers/potion.mjs putOnCreature). */
  potionApply: `${SYSTEM_ID}.potionApply`,
  spendTrap: `${SYSTEM_ID}.spendTrap`,
  unarmTrap: `${SYSTEM_ID}.unarmTrap`,
  learnTrap: `${SYSTEM_ID}.learnTrap`,
  spendRiggedTrap: `${SYSTEM_ID}.spendRiggedTrap`,
  takeTrap: `${SYSTEM_ID}.takeTrap`,
  /** Sent to the invited user (not the GM): an invitation to a game; the answer is { accept, tokenUuid }. */
  challengeInvite: `${SYSTEM_ID}.challengeInvite`,
  /** Sent to a player of a running challenge: a question of the game; the answer is { choice }. */
  challengeAsk: `${SYSTEM_ID}.challengeAsk`,
  /** Sent to the owner of a character of a running challenge: aim a shot of the game Sejmi elfa (a window with the picture; scripts/games/sejmi-elfa/challenge.mjs). The answer is { key, x, y }, or {} when nothing was aimed. */
  challengeAim: `${SYSTEM_ID}.challengeAim`,
  /** Sent to the same user after the shot was rolled: show where it landed (the window of challengeAim goes on). The answer is { shown } once the window is closed. */
  challengeAimResult: `${SYSTEM_ID}.challengeAimResult`,
  /** Sent to the owner of a character of a running challenge: does it hold an item of this name? The answer is { has }. */
  challengeHas: `${SYSTEM_ID}.challengeHas`,
  /** Sent to the owner of a character of a running challenge: take the coins and items it staked and lost, give what it won (bounded by what its player confirmed). The answer is { ok, taken, debt, given, lost }. */
  challengeSettle: `${SYSTEM_ID}.challengeSettle`,
  /** Sent to the owner of the receiving character: "X is giving you Y. Accept?"; the answer is true or false. */
  giveOffer: `${SYSTEM_ID}.giveOffer`,
  /** Sent to the GM after the offer was accepted: move the item (with what is in it) to the receiver. */
  giveItem: `${SYSTEM_ID}.giveItem`
};
