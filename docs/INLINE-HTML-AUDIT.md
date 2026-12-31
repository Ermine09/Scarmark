# Inline HTML audit

Audit of 2026-12-05: HTML built as strings in `module/` instead of in templates. About 116 tag constructions in 20+ files (59 variables with HTML template literals, 12 `innerHTML` assignments, 10 functions returning HTML strings). None of the cleanup below is done yet; there are no `selectOptions`, `inputOptions` or `formGroup` Handlebars helpers (helpers/handlebars.mjs) and shared partials live in `templates/common/`.

Done: the betting dialog renders `templates/dialogs/betting.hbs` with the context of `helpers/betting-view.mjs` (`showStakes`, helpers/challenge-dialogs.mjs); it only fills in the numbers and item chips as they change. Chat cards use `cardHtml`, `cardLine` and `testCard` (helpers/chat.mjs) consistently.

## Keep as is

- Chat card helpers (`helpers/chat.mjs`): consistent, helper-based.
- Single-line formatters (`view/action-card.mjs` wound summary, `helpers/world-news.mjs` news line): too small to template.
- SVG generation (`sheets/armor-doll.mjs`): programmatic paths, not UI templating.
- Icon class swaps (`sheets/tab-menu.mjs`, `helpers/carrying-ui.mjs`).

## To template (high priority)

- Challenge board (`helpers/challenge-dialogs.mjs`, `boardCell` and the board dialog): move to `templates/dialogs/challenge-board.hbs`.
- Crafting request and result cards with lists (`helpers/crafting.mjs`).
- Treatment aid checkboxes (`helpers/treatment.mjs`): use an `inputOptions` helper.

## To template or helper-ize (medium priority)

- Combat dialog options (`helpers/combat/dialogs.mjs`: `aspectOptions`, `aimOptions`, `aimPartOptions`): a `selectOptions` helper.
- Form rows (`const row = (label, control) => ...`) in `sheets/calendar-window.mjs`, `sheets/world-news-dialog.mjs`, `sheets/actions/forms.mjs` and `helpers/shop-barter.mjs`: a `templates/common/form-group.hbs` partial.
- Search and menu results (`sheets/gear-search.mjs`, `sheets/effect-menu.mjs`): partials or helpers.
- Select option builders (`helpers/shop-convert.mjs`, `sheets/actions/forms.mjs`, `helpers/challenges.mjs`, about 20 occurrences) and checkbox or radio builders (about 8): `{{selectOptions items selected labelKey="name" valueKey="id"}}` and `{{inputOptions items "checkbox" "name" checked labelKey="label"}}`.

## Plan

1. Add the helpers `selectOptions`, `inputOptions`, `formGroup` and the partial `templates/common/form-group.hbs`.
2. Convert the challenge board, the crafting cards, the treatment aids and the combat options (about 116 down to about 60).
3. Convert the form rows, the search results and the effect menu (about 40 left).

Rules: reusable helpers for repeated patterns, full dialogs as templates, data preparation apart from presentation; do not template single-line utilities or break helper patterns that work. Future code: no new inline HTML patterns.
