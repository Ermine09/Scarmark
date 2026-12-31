# Scarmark

A custom TTRPG system for [Foundry Virtual Tabletop](https://foundryvtt.com/): low magic, mechanically lean, roleplay before calculation. Rolls, combat, wounds, armor wear, effects, shops, crafting, looting, traps and tavern games are automated inside Foundry. The interface is Czech with an English source.

Scarmark is a non-commercial fan project, made for the joy of the game.

Status: 1.6.4. Requires Foundry VTT v14 (verified on 14.371). Release history: `CHANGELOG.md`.

## Install

The manifest `download` URL is a branch zip, so Foundry cannot install the system from the manifest alone yet. Install by copying this repository to `Data/systems/scarmark` in your Foundry user data, or for development by a symbolic link to it (changes are visible after a reload, F5). Then `npm ci` to run the checks; commands are in `docs/AGENTS.md`.

## Time

Many ready-made Active Effects (potions, alcohol and hangovers, poisons, diseases) last minutes, hours or days of in-game time. The system keeps the time itself and needs no calendar or clock module:

- **Time panel:** the GM moves or sets the time; a combat round takes 60 seconds. It is docked beside the sidebar (compact or full); the clock button among the token controls hides and shows it.
- **Calendar:** opened from the panel; events (journal entries), the moon and the seasons. A scroll icon by the date in the panel shows the events of today. On the day of an event a "Chronicle" card appears in chat.
- **Scenes:** each can follow the time of day, with sunrise and sunset by season and lighter nights by moonlight.

If the world used Simple Calendar Reborn or SmallTime, turn both off; the notes of Simple Calendar and the scenes linked in SmallTime are taken over as they are.

## Documentation

- `docs/README.md` - reading order by task (change code, add a game, ship a release, test in Foundry).
- `docs/AGENTS.md` - the code guide (humans and AI): working rules, reusable helpers, repository map, tests. `docs/CONTRACT.md` - what is stored and must never be renamed.
- `docs/RULES_INDEX.md` - where each game mechanic lives. `docs/RELEASE.md` - releases and packs.
- `docs/SMOKE_TEST.md` - the manual check in Foundry.
- `tests/README.md`, `css/README.md`, `module/config/README.md` - tests, stylesheets, rule values.

## Credits

### Icons

Icons are from [Game-Icons.net](https://game-icons.net/), used under the [Creative Commons Attribution 3.0 (CC BY 3.0)](https://creativecommons.org/licenses/by/3.0/) license. Artists whose work appears in this system:

- [Delapouite](https://delapouite.com/)
- [Lorc](https://lorcblog.blogspot.com/)
- Skoll
- Willdabeast
- Sbed
- DarkZaitzev
- Lucas
- Carl Olsen
- Caro Asercion
- Irongamer
- Sparker
- Rihlsul
- Quoting
- Cathelineau
- Kier Heyl

Icon files that have been recoloured, cropped or otherwise modified remain under CC BY 3.0 with attribution to their original authors above.

### Maps and artwork

The maps were made partly in [Inkarnate](https://inkarnate.com/) and partly with the help of AI. The artwork (tarot cards, posters, the landing screen) was made with the help of AI. All of it is the work of the project's author.

The posters that show hatred towards elves and gnomes are in-world propaganda of a fictional church. They are part of the story and do not express the views of the author.
