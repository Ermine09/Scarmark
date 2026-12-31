# Documentation guide

Start with `AGENTS.md` for any change; then by task. Links are relative to `docs/`.

| Task | Read, in order |
|---|---|
| Change code | [AGENTS](AGENTS.md) (rules, helper table, repository map, tests) -> [VISUAL-STANDARDS](VISUAL-STANDARDS.md) if the user will see it -> [RULES_INDEX](RULES_INDEX.md) (mechanic -> files -> test) -> [CONTRACT](CONTRACT.md) if you touch anything stored -> [tests/README](../tests/README.md) |
| Add or change a game, a shop, an effect, a trap, a recipe | [CHALLENGES](CHALLENGES.md) and [GAME_MACROS](GAME_MACROS.md) (games); [SHOPS](SHOPS.md); [LIBRARY_CONTENT](LIBRARY_CONTENT.md) (effects, actions, regions, traps, demos); [TAGS](TAGS.md) (item tags and crafting); [MACRO_API](MACRO_API.md) (what an action macro receives) |
| Ship a release | [RELEASE](RELEASE.md) (checklist, versions, packs) -> `../CHANGELOG.md` -> [OPEN-FINDINGS](OPEN-FINDINGS.md) |
| Test in Foundry | [SMOKE_TEST](SMOKE_TEST.md) (do X, expect Y, a status per item) |
| Translate or write Czech text | [LOCALIZATION-STYLE](LOCALIZATION-STYLE.md); mechanics in [RELEASE](RELEASE.md#translations) |
| Publishing work (books, illustrations) | [PUBLISHING](PUBLISHING.md) |

Other: [css/README](../css/README.md) (stylesheet order), [module/config/README](../module/config/README.md) (rule values), [tests/golden/README](../tests/golden/README.md) (golden fixtures), `archive/` (older changelogs and finished audits).
