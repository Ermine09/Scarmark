# module/config

Authoritative game-rule VALUES: pure data, no Foundry globals (no game, CONFIG, Hooks, ui, canvas, foundry), no imports from data/, helpers/, sheets/ or foundry/. A game rule number is not written as a literal anywhere else; the few that still are (dice names, a percent factor, effect priorities) are listed in docs/RULES_INDEX.md, last section. Import from `config/index.mjs`, never from a single file.

| File | Holds |
|---|---|
| index.mjs | the barrel: re-exports every file below (and nothing else) |
| attributes.mjs | the 9 attributes, the attribute key lists per actor family, character-only attributes, legacy attribute map |
| penalties.mjs | fatigue, load and condition steps, ESL cap, endurance and capacity attributes, the fixed skill penalty per point, the percent factor |
| vocab.mjs | choice lists (aspects and their letters, combat skills, categories, sunsigns, months ...), SKILL_MOD_KEY_PREFIX, ROLL_MOD_KEY_PREFIX and ROLL_MOD_GROUPS (the roll modifier scopes), ROLL_OUTCOME_KEY_PREFIX and ROLL_OUTCOMES (forced outcomes), GENDERS, FEMALE_GENDER, GENDERED_LANGUAGES and GENDER_FORMS_SEPARATOR (male and female forms), effect keys and the effect picker groups |
| wounds.mjs | wound level range, vital wounds, healing times, injury catalog, stun test |
| treatment.mjs | medical aids, helpers, the treatment outcomes, the leech |
| locations.mjs | the 19 canonical armor locations, injury thresholds, legacy location map, fumble and stumble test locations, LOCATION_SIDES (left, right), SIDED_TYPES (the 9 types that have a left and a right side) and LEGACY_SIDED_KEYS (the old "leftArm" style keys, read only by the armor coverage migration) |
| combat.mjs | outnumbered steps, strike dice, shock factor, armor wear and piercing, AIM (aim zones and the called parts with their penalties), range penalties, clash and round values |
| esoterics.mjs | spell level and invocation circle steps, outcome tables |
| tests.mjs | d100 critical step, test multipliers, shock fallback |
| statuses.mjs | status effect penalties, the body states (Grappled, Entangled, Prone: BODY_STATES and what they exempt), the defenses a status refuses (STATUS_REFUSED_DEFENSES), what a status does to Move, and the statuses that cost the turn |
| items.mjs | data model limits and defaults (QUALITY_INITIAL, QUALITY_MAX, ARMOR_LAYER_MAX, the Artifact class, Spell level, Spell class and Invocation circle limits, CONTAINER_CAPACITY_INITIAL, SUNSIGN_BONUS_INITIAL, ATTRIBUTE_BASE_INITIAL), the inventory and stack types, FORM_LIMITS (the min and max the templates put on number inputs, built from the limits above), TOXICITY_SKILL (the skill a consumable's toxicity lowers) |
| actions.mjs | the roll-downs of the Actions panel (targets, triggers, kinds) and their keys, the effect types and the keys of item modifiers |
| regions.mjs | the region behavior of the system: when it is set off, who sets it off, how often, and the events it listens to |
| time.mjs | seconds per effect duration unit, the seconds of a combat round, the seasons (start day, sunrise and sunset), twilight, the scene darkness values, the moon (MOON) and the buttons of the time panel (TIME_STEPS) |
| forms.mjs | forms (one character, several sheets): the areas a form can carry (FORM_AREAS) and the flags of the link (FORM_FLAGS) |
| carrying.mjs | carrying (riders): default body weight by token area (BODY_WEIGHT_BY_SIZE), the carry modes and the token flags of the link |
| group.mjs | solidify group: the token flags of the link (GROUP_FLAGS) and the pictures of its marks |
| loot.mjs | looting a corpse: the item types that can be taken, the lock lease, the search time and the time to take one item |
| challenges.mjs | the games folder, the time to answer, the limits of a question, CHALLENGE_GAME_FILES (the games that ship) |
| crafting.mjs | formulas: tiers, difficulty, the elements a craft can claim |
| giving.mjs | which actors can be given items and how long the owner has to answer |
| shop.mjs | coins (COIN_TAG, COIN_PACK, COIN_CHANGE_VALUES) and the values of shops |
| activity-log.mjs | the prefix of the console activity log |
| view-mode.mjs | VIEW_MODES (auto, computer, mobile) |
| piles.mjs | items dropped on the map: the item types that can be dropped, the folder and picture of a pile, the light sources that can be put down lit |
| skills.mjs | the hardcoded skill list (SKILLS: key, category, attributes, sunsign bonuses, icon), the language skill, ESOTERIC_CATEGORY and ESOTERIC_KIND_RELIGION (what makes a skill a religion), the Vitality multiplier, the replaced old skills and the skill icon path |
| effect-tags.mjs | the vocabulary of effect tags by axis, and their parents |
| patrols.mjs | patrols: actor types, the statuses that hold or end a patrol, awareness levels, defaults, the reaction catalogue |
| potions.mjs | potions: their kinds and what one can be used on |
| traps.mjs | trap actors: the actor, item and behavior types, the Traps folder and default picture, difficulty and size limits, what a trap does after it goes off, the region shapes |
| actors.mjs | the default hit locations and base skills of a new actor, the Dodge and Initiative skill names |
| maneuvers.mjs | the maneuvers and tactics offered by the combat helper dialog (lang keys and action descriptors): UI values, not game rules |
| ui.mjs | click, delay and size constants of the interface: UI values, not game rules; the MANNEQUIN_* constants of the mannequin (its artwork path and size, the order of its parts, how strongly it tints) |

CONFIG.SCARMARK / game.scarmark.config (module/config.mjs) only assembles these values and the functions of module/rules/ for macros, sheets and templates. Its keys and results are pinned by tests/config.test.mjs; do not regenerate tests/config/scarmark.snapshot.json to make it pass.

Some values are read only by macros through CONFIG.SCARMARK (weaponSkills, injuryTypes, traitCategories, characterOnlyAttributes, effectKeys, woundLevels, SHOCK_THRESHOLD ...). They are part of the persisted contract in docs/CONTRACT.md: keep them even where no module code reads them.

Values that follow from each other are derived, not repeated (LOAD_MAX_STEPS from LOAD_MAX_FACTOR and LOAD_STEP, SHOCK_THRESHOLD from CONDITION_BANDS, WOUND_LEVELS from MAX_WOUND_LEVEL, FORM_LIMITS from the limits in items.mjs); tests/rules-safety.test.mjs pins the results.

The lint guard in eslint.config.mjs applies to module/config/**, module/rules/** and module/view/**. See docs/AGENTS.md for folder ownership.
