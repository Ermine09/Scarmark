# Scarmark stylesheets

Registered in the `styles` list of `system.json`. **The order of that list is the load order, and the load order is the cascade precedence**: for rules of equal specificity the file listed later wins. No `@import` is used. Keep the order below when adding or moving rules.

| # | File | Area |
|---|------|------|
| 1 | `base/tokens.css` | Design tokens and the dark/light palette (`--sm-*`). |
| 2 | `base/sheet.css` | Sheet shell (incl. the actor `.window-content` flex column), tabs, dividers, section headings, hidden scrollbars, fieldset boxes (Combat / Armor), drag markers (`.sort-drop-*`, `.sm-drop-target`). |
| 3 | `base/controls.css` | Checkboxes, checkbox rows, Artifact toggle. |
| 4 | `base/tooltips.css` | Floating tooltip with the item details shown on gear rows. |
| 5 | `actor/header.css` | Actor header and condition bar. |
| 6 | `actor/attributes.css` | Attribute cards (Skills tab), profile row, traits and Special Abilities (Profile tab). |
| 7 | `actor/skills.css` | Skills tab. |
| 8 | `actor/gear.css` | Gear tab, Containers tab and the Gear tab containers section. |
| 9 | `actor/lists.css` | The shared list shell of the actor sheets (`list.hbs`), the per-list column tracks (`--sm-cols`), the columns that fold in a narrow window. Loaded after `gear.css` (same specificity: this file wins) and before `base/mobile.css`. |
| 10 | `actor/layout.css` | Blocks arranged by the player: two columns, compact pairs, the reset link. |
| 11 | `actor/container-sheet.css` | Chest list on the Container actor sheet. |
| 12 | `actor/combat.css` | Combat tab and the shared action cells of Combat and Esoterics tables, heavy-bleeding marker. |
| 13 | `actor/armor.css` | Armor tab: the boxes of the hit locations, the figure and the armor list; the mannequin (`.sm-mannequin`, its tip and the --sm-mannequin-* colors), shared with the armor sheet. |
| 14 | `actor/esoterics.css` | Esoterics tab. |
| 15 | `actor/effects.css` | Effects tab, the Add drop-down (effect library), light-theme effect icons. |
| 16 | `actor/journal.css` | Journal tab. |
| 17 | `item/common.css` | Shared item sheet parts (header, Details field recipe, `.plain-label`), Description editors. |
| 18 | `item/skill-trait.css` | Skill and Trait sheets (header, sunsign rows, Trait body). |
| 19 | `item/effects-flat.css` | Flat Effects list on items; the header row and the tools column it shares with the Actions panel. |
| 20 | `item/actions.css` | Actions list on items. |
| 21 | `item/equipment.css` | The `.sm-item-form` boxes and rows of every item sheet that has them (Gear, Weapon, Armor, Armor Location, Missile, Container, Injury, Skill, Psionic, Spell, Invocation), the label and legend fonts (also of the effect sheet boxes); the Locations box of the armor sheet (the mannequin beside the covered locations). |
| 22 | `item/formula.css` | The formula sheet (tag, quantity and bin in one row; the craft test fields). |
| 23 | `item/effect-sheet.css` | The effect sheet (header, boxes, grid of the change rows). |
| 24 | `item/trap-form.css` | The settings of a trap (the Trap tab, the trap actor's sheet): the three rolls with their four results each, the chips of a result's actions. |
| 25 | `foundry/region-behavior.css` | The sheet of the region behavior. |
| 26 | `chat/cards.css` | Chat cards. |
| 27 | `dialogs/dialogs.css` | Combat helper (`.smch`) and the Tactics window (`.sm-tactics`), both outside `.scarmark`, so they use their own `--smch-*` variables instead of the `--sm-*` tokens. |
| 28 | `dialogs/workbench.css` | The workbench window (crafting; `.workbench`). |
| 29 | `dialogs/patrol-list.css` | The list of the guards of a scene (patrols; `.patrol-list`): the Gear tab's list with its own columns. |
| 30 | `dialogs/challenge-board.css` | The challenge board dialog: tiles in titled groups (`.sm-board-dialog`). |
| 31 | `dialogs/shop.css` | The shop window of a customer (`.shop-window`) and the tables of the shop sheet. |
| 32 | `base/mobile.css` | The small forms of the parts of an actor sheet (`sm-fit-*` classes put on the sheet by `sheets/adaptive-view.mjs`). Loaded late, so it wins over the rules it changes. |
| 33 | `foundry/time-panel.css` | The time panel (`.sm-time`, a `.scarmark` box without a window frame beside the sidebar); its box and button rules serve the combat panel too. |
| 34 | `foundry/combat-panel.css` | The combat panel (`.sm-combat`). |
| 35 | `foundry/calendar.css` | The calendar window (`.sm-calendar`, a `.scarmark` window). |
| 36 | `foundry/world-news.css` | The world news dialog (`.sm-news`, a `.scarmark` window): one line per country, the country in bold. |
| 37 | `foundry/compendium-sidebar.css` | Compendium sidebar rows (outside `.scarmark`, uses core variables). |

Exceptions: the `--smch-*` variables (combat helper colours in `dialogs/dialogs.css`) are defined on `.smch`, outside `.scarmark`, on purpose. `--sm-cols` (inventory row columns) is set per section in `actor/gear.css`, not in `tokens.css`.

The only `!important` rules, kept on purpose because no selector of ours can beat what they guard against (core rules and the way a browser puts flex items on a line; checked against Foundry only by hand): in `base/mobile.css` the tab menu toggle `display: flex`, the tabs hidden until the menu is open (`display: none`) and shown when it is (`display: block`).

Rules: colours and repeated values are `--sm-*` tokens; no `!important` (except the three above); selectors stay at the lowest specificity that works; class names used by templates, modules and macros are not renamed.
