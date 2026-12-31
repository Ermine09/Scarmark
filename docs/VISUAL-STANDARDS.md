# Visual standards

How things look and behave on the sheets, windows and token controls, taken from the parts that are finished and used everywhere. **Check this file before building or changing anything the user sees**, and reuse the part that exists (the template partial, the CSS class, the function) instead of drawing a new one. A new kind of thing gets a section here in the same change ([AGENTS](AGENTS.md), working rule 7).

Where the values live: [css/README](../css/README.md) (the load order, the cascade) and `css/base/tokens.css` (every token below).

## Tokens and themes

- Colors, fonts, gaps, the radius and the two border lines are `--sm-*` tokens (`css/base/tokens.css`). No literal color in a rule; the dark palette is the default and the light one switches on with Foundry's `theme-light`, so a rule that uses tokens works in both.
- Fonts: `--sm-font-heading` (Cinzel) for headings and the name column header, `--sm-font-body` for the rest. Sizes: `--sm-fs-sm` for secondary text (notes, column headers, hints), `--sm-fs-xs` for the smallest labels, `--sm-fs-row` for compact table rows. Gaps: `--sm-gap-xs/sm/md/lg`.
- Lines: `--sm-line` (a 1px border) and `--sm-rule-accent` (the 2px accent rule under a heading or a list header). A pop-up has `--sm-shadow-popup`; frames, rows and fields have no shadow of their own.
- Mind both themes: check a new element in the light theme too. Foundry draws a faint shadow around every field there; see "Fields".

## Lists of rows

One list for everything that is a table of rows (the Gear, Containers, Combat, Esoterics and Armor tabs, the workbench):

- The shell is the partial `templates/actor/partials/list.hbs` (a header, an `ol.gear-list`, rows `li.gear-entry`, an empty row `li.gear-empty`). The cells are `col-name`, `col-qty`, `col-weight`, `col-num`, `col-notes`, `col-places`, `col-actions`. The columns of a list are `--sm-cols` in `css/actor/lists.css` (or `gear.css`), built from the column tokens `--sm-col-*`. Do not make a second table for a list of rows.
- Every Add link (and a Remove link beside it) is `a.sm-add`; every icon at the end of a row is `a.sm-icon`, the trash also `.sm-delete` (`css/base/controls.css`). Do not style them per tab.
- Shared looks, all in `css/base/controls.css`: removable tag `.sm-chip` + `a.sm-chip-remove`, box title `legend.sm-box-title`, group title in a dialog `.sm-group-title`, minus / plus `a.sm-step`.
- A row is **one line**, whatever the width of the window: names, numbers, Notes and headers use `white-space: nowrap` and an ellipsis, the full text is in the tooltip. The narrow forms fold columns away instead (`sm-fit-*`, `sheets/adaptive-view.mjs`, `css/base/mobile.css`, [AGENTS](AGENTS.md) "How a list folds"); a new column goes into a fold group (`fold-2`, `fold-3`).
- A column that should be as wide as its longest value uses `minmax(0, max-content)` and the list as a subgrid (`gear-section--invocation`, `gear-section--injury`); a fixed width stays a token.
- The header is sticky and has the accent rule; numbers are centred with tabular digits, names and Notes are left-aligned; every other row has the zebra tint and the row under the pointer lights up.
- A number field in a row (`input.esoteric-field`) fills its column.
- A header cell sorts its table on a click (every column but Notes and the icons; `.sm-sortable`, the pointer is a hand and the hint is the title); a second click reverses. No arrow on the header: it would change the width of the cell and break the columns.
- A box of the Armor tab with GM controls (`.armor-locations`) has them in its legend, at the right end of the title line (`.armor-locations-actions`, "+ Vložiti | - Odníti"; the legend spans the frame and a flex line runs between the title and the links).
  - Deleting outlines what can be clicked (`.is-removing`).
- A tab of several titled effect lists (the potion Effects tab, one list per target) follows the Effects tab of the character:
  - Each list has the section heading (Cinzel, the accent rule).
  - The column names stand once above the first list.
  - A list's own Add link sits at the right end of its title line (`.effects-title-line`, the effects-table partial with `tableTitle` and `addAction`).
  - Add opens the effect menu (a blank effect and the effect library), as on every Effects tab.
- The name of a container block on the Containers tab (`.container-name`) folds it on a click (it does not open the sheet, the pen does); its arrow turns (`.sm-folded`). The weight of a container block (`.container-capacity`) has a fixed column, centred, so the blocks line up.

## Icons

- **Row icons** (`col-actions`): plain `<a>` with a Font Awesome solid icon, the class names of the Gear tab: `gear-edit` (pen, muted), `gear-delete` (trash, accent color, only for those who may delete), `gear-post` (chat bubble, muted), `gear-carry`, `gear-store`, `gear-use`. Order: what the row does, then edit, then delete. A new list uses the same classes and the same order.
- **Token controls** (the buttons on the left of the canvas): added with `addTokenTool` (`helpers/token-tools.mjs`); one `button: true` tool per function.
- **Tabs** of an actor sheet: each has an icon (`TAB_ICONS`, `config/ui.mjs`; a new tab gets one there). The names show while they fit in one row; then the icons, with the name as the tooltip (`sm-fit-tab-icons`); then the menu button (`sm-fit-tabs`).
- **The (i)** of a row is `.sm-info` and shows only in the narrow forms, never in a category that stands beside another (a pair on the Gear tab: its rows have the tooltip on hover); the tooltip of a thing is `helpers/item-tooltip.mjs`.

### Core icons in the light theme

Foundry's own icons (`icons/svg/`: the default item bag, a macro's dice, effect and status icons) are white and vanish in the light theme. One rule darkens them on every Scarmark surface and in the sidebar lists (`css/base/controls.css`, "Core icons in the light theme"); do not add a per-place copy of it. A picture of our own (`icons/`, `artwork/`) keeps its colors. A new surface that shows item or effect icons is a `.scarmark` root, so it is covered; one that is not (a Foundry window we add to) is added to that rule.

### Icons of an item

An item's icon is shown wherever the item is shown, **unless its own sheet does not show it**: the tooltip of such an item (the Injury) has no icon either (`ITEM_TYPES_WITHOUT_ICON` in `config/ui.mjs`, used by `view/item-tooltip.mjs`). When a sheet gains or loses its icon (the `portrait` partial in its header), change that list in the same change.

### Icons of a two-state action

An action that has two states (climb on / get down, chain / unchain, solidify / release, show / hide the time panel, crown / take the crown away) has **one icon, never two**. The icon follows the state of what is selected and shows what a click does:

- the plain icon when the state is off and a click switches it on;
- the **crossed-out icon** when the state is on and a click switches it off (a chained token: the crossed chain; a carried token: the crossed paw).
- The tooltip says what the click does in that state.

How: `stateIconClasses(icon, crossed)` (`rules/state-icon.mjs`) gives the classes: the crossed form Font Awesome has (`fa-link-slash`, `fa-droplet-slash`, `fa-eye-slash`; the list is `CROSSED_FORMS`), else the icon with `sm-crossed`, which strikes it through (`css/base/controls.css`).

In a template: `{{stateIcon 'fa-droplet' state}}`.

For a token control: `paintToolIcon(name, { icon, crossed, title })` (`helpers/token-tools.mjs`), called from `renderSceneControls`, `controlToken` and whatever changes the state.

Never write the two icons into the template or the controls by hand; never hide one of two buttons.

The bleeding column of a wound (a drop, or a dash when it does not bleed) shows a state in a table cell and stays as it is. A toggle that shows a **state** and not an action (the switch `fa-toggle-on/off` of an effect, the briefcase/box of a carried item) is already one icon that changes with the state and stays as it is.

### Equip and wear, and what is in use

Putting a weapon in hand (Equip / Unequip) and putting armor on (Put on / Take off) are two-state actions with one icon each, but on the Gear tab they are an exception to the crossed-out icon (owner, 2026-12-15): the icon is the same plain one in both states (a sword, a bow and arrow, a protective shield) and it is red while the piece is in use (`gear-wear--on`, `gear-equip--on`); the tooltip says what a click does.

A piece in use has an ordinary row there (no bar, no tint, no check mark).

The Combat and Armor tabs have the same plain icon too (owner, 2026-12-15): a sword on the Combat tab, a protective shield on the Armor tab, never crossed out.

Natural weapons and armor are not listed on the Gear tab; they stay on the Combat and Armor tabs.

## Sliders

A number in a fixed range that is set by dragging (the patrol speed) is a slider: `<input type="range" class="sm-slider">` (`css/base/controls.css`), with its value written beside it in an `<output>` that follows the drag. A slider that does not apply (a guard that does not patrol) is greyed (`:disabled`). The number is always visible beside the slider. An angle also gets a small wedge that opens upward (`patrol-wedge`), when it fits the layout. A slider that is shown in two places shows the same stored value in both and writes it to the same place.

## Choices, number steppers and box actions

Built for the Hlídkování tab and the list of guards (css/dialogs/patrol-list.css), reuse them for the same need:

- **A choice of one out of two or three** (the way of a path, the end of a path, an alert level): the small buttons `.patrol-seg` in one frame, the pressed one lit in the accent color (`aria-pressed="true"`, or a radio inside `.patrol-seg-item` when the choice is a form field). Not a drop down: every option stays in sight. Where the choice is one more field of the form, use radios, otherwise buttons with `aria-pressed`.
- **A number the GM changes often** (a reach, a turning speed): the field with a - and a + beside it (the partial `patrolStepper` in actor/parts/patrol.hbs, wired by `wireSteppers`); a number that has limits and a feeling (an angle, a speed, a chance) is a slider.
- **An action of a whole box** ("Zkopírovat jinému tokenu"): a link at the right end of the legend (`.patrol-box-actions`), as on the locations box of the Armor tab.
- **A description** of a field or a section (what a mode does, how a number is read) is an (i) beside its label, `<i class="fa-solid fa-circle-info patrol-info" data-tooltip="...">`, shown on hover; not a line of text in the box (`p.effect-hint` under a field is the old way; the Trap tab uses the (i) for its tier, region and behavior hints).
- **Two things side by side** (the two cones): `.patrol-cones`, a grid that goes to one column when the window is narrow.

## Drag handles

The name of a category of the Gear tab is its drag handle: the pointer over it is a hand, and there is no grip icon. Where a drop would go is shown on the target: a line above or below it, a dashed half beside it (`sm-drop-*`).

## Fields

- A field that reads as plain text (an attribute, a durability, a skill Notes, a specialization) has no frame at rest and shows it on hover and focus: transparent border, `background: transparent`, and `box-shadow: none` (Foundry's light theme draws a shadow on every field, so each frame-less field resets it; css/base/controls.css). The frame on hover is the border and the surface background, as on `input.armor-piece-dur` and `input.col-notes`.
- A field in a box (a Details or `.sm-item-form` field) has the frame always: `var(--sm-line)`, `var(--sm-surface)`, the padding `--sm-pad-field`.
- The name of a sheet has no frame at all (`name-input`).
- Checkboxes are the custom box of `css/base/controls.css` (`.checkbox-label`); an inline number box with a label is `.sm-inline-field`.

## Windows and dialogs

- Every window is a `.scarmark` root so the tokens apply; windows that have a frame use ApplicationV2 and a `Handlebars` part. A window without a frame (the time panel) closes without the animation (`close({ animate: false })`).
- Buttons in a window follow `css/dialogs/workbench.css` and the chat-card buttons: an icon, then the word; a button that does the main thing of the window stands at the right end of its line (`margin-left: auto`), on the line of what it works with when there is one.
- A question to the player is the betting dialog, the board of tiles or `pickOne`/`pickButton`; do not build another dialog for a choice ([AGENTS](AGENTS.md) "Need X, use Y").

## Chat cards

Every message the system posts to the chat (an attack, a craft, a wound, a shop transaction, a challenge bet) is a **Scarmark chat card**: the `.scarmark-card` frame with optional title, body and buttons. All cards are built from the same helpers and share one CSS file; never build `<div class="scarmark-card">` manually.

### Structure

**Core function:** `cardHtml({ cls, title, body, buttons, attrs })` (`helpers/chat.mjs`)

```html
<div class="scarmark-card {cls}" {attrs}>
  <div class="card-title">{title}</div>  <!-- optional gold heading -->
  {body}                                  <!-- lines, blocks, etc -->
  <div class="card-buttons">{buttons}</div>  <!-- optional buttons -->
</div>
```

**Building blocks** (all in `helpers/chat.mjs`):
- `cardLine(html, cls)` - one line of a card
- `cardSep` - horizontal rule between blocks
- `cardButtons(html)` - button row wrapper
- `cardPrompt(html)` - question ("Defender, choose:")
- `cardBlock(title, body)` - titled block without roll
- `cardList(items)` - list inside a card or block
- `testBlock({...})` - full test: title, Target, Roll, outcome
- `testCard({...})` - standalone test card (wraps testBlock)

**Actor names and text:**
- `actorName(name)` - bold gold actor name; **always use this, never escape the name alone**
- `cardText(key, data)` - localized sentence with safe HTML; `data` values are escaped, except actorName and cardText go in as they are

**Posting:**
- `speak(actor, content, {rolls, flags, whisper, alias})` - post any card
- `sayText(actor, text, {html, rolls})` - post one line of escaped text
- `say(actor, key, data)` - post one localized line

### The `cls` parameter

The `cls` parameter ("`attack-card`", "`challenge-bets`", "`craft-card`") is a **semantic marker for identification, not for styling**. All cards share the same CSS; a new card type does not need new CSS. Valid values:

| Class | When |
|-------|------|
| `attack-card` | Declared attack with defense choice |
| `result-card` | Attack resolution (rolls and outcome) |
| `strike-card` | Strike application (damage, wounds) |
| `clash-card` | Weapon or shield clash (Durability tests, breakage) |
| `sm-maneuver-card` | Tactical maneuver |
| `sm-lost-turn` | Lost turn notification |
| `sm-carry-card` | Token carrying announcement |
| `craft-card` | Craft result |
| `craft-request` | Craft request to GM |
| `bargain-request` | Shop bargain request |
| `barter-request` | Shop barter request |
| `challenge-results` | Challenge game results |
| `challenge-rounds` | Challenge round tracker |
| `challenge-bets` | Betting card (stakes, wins, losses) |
| `history-card` | Historical events for the day |
| `trap-card` | Trap trigger results |
| `test-card` | Generic standalone test |
| *(none)* | Simple announcement (no cls needed) |

### CSS

**File:** `css/chat/cards.css` (one file, all cards)

All cards share the base `.scarmark-card` styling: border (`--sm-line`), radius (4px), padding, background (`--sm-bg`). Title is bold gold (`--sm-gold`), actor names are bold gold (`.actor-name`), outcomes are color-coded (`.outcome-cs/ms/mf/cf`), buttons flex-wrap and hover with the accent color.

The CSS uses tokens throughout and works in both themes.

Do not add per-card-type CSS; a new card uses the existing styling.

### Examples

**Simple announcement:**
```javascript
await speak(actor, cardHtml({ body: cardLine(esc("Maximilian rests for the night.")) }));
```

**With actor name:**
```javascript
await say(actor, "SCARMARK.Rest.card", { who: actorName(actor.name) });
// lang key: "{who} rests for the night."
```

**Test card:**
```javascript
await speak(actor, testCard({ title: "Climbing", target: 50, roll: 42, level: "ms" }), { rolls: [roll] });
```

**Card with buttons:**
```javascript
const buttons = cardButtons(cardButton("stun", { victim: target.uuid }, esc("Stun test")));
await speak(actor, cardHtml({ title: esc("Wound"), body: cardLine(esc("Maximilian is hit in the head.")), buttons }));
```

### Rules

1. **Always use `cardHtml`** - never build `<div class="scarmark-card">` manually
2. **Always use `actorName()`** for actor names - never escape the name alone and put it in bold
3. **Always use `cardText()`** for localized sentences with names - it escapes values and keeps actorName safe
4. **Never add per-card-type CSS** - all cards share the base styling
5. **Post with `speak`** - never call `ChatMessage.create` directly (the only exception is dice rolls with flavor text: `roll.toMessage({ flavor })`)

## Words

Text a player reads is in `lang/en.json` and `lang/cs.json` (the Czech words and forms: [LOCALIZATION-STYLE](LOCALIZATION-STYLE.md)); a thing named in a macro, a name or a tooltip gets a Czech name, never half-translated (a name such as "Zbožný skutek: Prayer" is a bug). Text style: hyphen `-` only, straight quotes, sentence case, no hard wrapping.
