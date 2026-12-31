# Scarmark

A custom TTRPG system for Foundry VTT (system id `scarmark`, 1.5.x beta, Foundry v14).

- Changing the system (code, tests, sheets, macros): read `docs/AGENTS.md` first, then follow it. Docs are updated in the same change as the code.
- Reading order by task: `docs/README.md`.
- Publishing work (books, illustrations, Word documents, the shared log): read `docs/PUBLISHING.md` instead; it does not apply to code.
- You may be written to in Czech: answer in the language of the user, but write code, comments, docs and commit messages in English.

## Commands

`npm ci` once, then:

- `npm test` - unit, schema, render snapshot, golden and lang tests
- `npm run lint` - eslint on `module` and `tests` (if the binary is not executable: `node node_modules/eslint/bin/eslint.js module tests`)
- `npm run check:cycles` - import cycles
- `npm run golden` - the golden fixtures alone
- `npm run lang:sync` - report `lang/cs.json` keys out of step with `en.json` (read-only unless `-- --write`)

Never run `npm run render:capture` or `npm run schema:capture` unprompted, and never edit `tests/golden/*.json` or regenerate a snapshot to make a failing test pass: a failing check is information. Details: `docs/AGENTS.md`, "Tests and commands".

## Rules in one line each

- Search for what exists and reuse it (`docs/AGENTS.md`, "Need X, use Y"); hard rule: never write a function, partial or CSS rule before searching for one that does the job. Smallest change that solves the real problem.
- Anything the user sees (lists, icons, fields, windows, buttons, token controls): read `docs/VISUAL-STANDARDS.md` first and follow it; a two-state action has one icon, crossed out while the state is on.
- Never rename or remove anything stored (`docs/CONTRACT.md`).
- Ask when a game rule reads two ways; do not guess.
- Do not delete, overwrite, commit, push or publish without being asked.
- Text style: hyphen `-` only, straight quotes, sentence case, no hard wrapping.
- Report what changed, which docs you updated, which checks ran, and what could not be verified outside Foundry.
