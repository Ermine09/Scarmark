# Patrols

A GM sets a creature, NPC or animal token on a scene to patrol: it wanders the map on its own, looks around with two cones of vision (active and passive), and reacts when a token of a player comes into them. Everything runs on the active GM's client; players only see the token move.

Status: built 2026-12-13 (1.5.x beta), untried in Foundry (docs/SMOKE_TEST.md "Patrols"). This file is the design and the reference; keep it in step with the code.

## Decisions (owner, 2026-12-13)

- Part of the system, not a separate module. A world setting `patrols` (on by default) switches the whole feature off.
- Actor types: `creature`, `npc`, `animal` (`PATROL_ACTOR_TYPES`). Not `character`.
- The actor holds the default style (`system.patrol`).
  - Every token of a creature, NPC or animal can patrol, and each token may have a style of its own (flag `patrol`, key `settings`: a complete copy made by the first change in the token editor), so several tokens of one actor patrol differently.
  - The on/off state is per token (flag `patrol`, key `active`), never on the actor. See "Settings of a token".
- "Hlídkuje" (owner, 2026-12-16) says whether a creature may patrol at all: the actor flag `patrolEnabled` (not part of the style, so copying a style does not copy it).
  - Ticked, the creature is a row of the list of guards, its sheet has the Hlídkování tab and its token HUD has the walking button; unticked, none of that exists and unticking stops its tokens on the scene.
  - The GM-only checkbox is in the sheet header, and the roster at the bottom of the list window has one for every creature, NPC and animal token of the scene.
  - Whether a token walks now is a separate thing (the token flag `active`: the walking man in the list, the HUD button).
  - A token that already walked before the tick existed counts as ticked.
- The list of guards shows only the ticked creatures, and the state of each (owner, 2026-12-14, an exception to docs/VISUAL-STANDARDS.md "Icons of a two-state action"): the walking man is lit while the token patrols and crossed and dim while it stands; the gear icon opens the actor's Hlídkování tab.
- The list of patrolling tokens covers the current scene only.
- Gaze: "follows movement" (looks where it walks) or "turns head" (sweeps around the walking direction, randomly or by a given number of degrees).
- Vision does not see through walls (sight walls clip both cones). "Nehmotnost" (`intangible`) ignores walls for movement and vision both, and traps; the token still never leaves the scene rectangle (padding excluded).
- Distances are in the scene's units (`canvas.dimensions`), never hardcoded metres.
- Movement: a biased random walk with memory (below),
  - A path of one location is the circle it wanders in (the old leash is gone from the UI and from the walk; a stored one is ignored).
  - A checkbox "Opens doors" (closed, unlocked doors only; locked doors are walls).
  - A guard closes behind itself every door it opened (always, no setting): once it is more than `DOOR_CLOSE_SQUARES` (1.5 squares) from the door and nobody, guard or player token, stands within a square of it; a door that is no longer open then (the GM locked or closed it) is left alone, and a door that was open to begin with is never touched.
  - Patrolling tokens never collide: each goes its own way.
- A trap (a region with the flag `trapToken`) is a wall for the guard only when the guard knows it and it cannot be passed (Traps below): it walks around it. A trap it does not know it walks into and it goes off. With Nehmotnost it walks through and the trap does not go off.
- Speed is a multiplier of a basis (`movement.speedBasis`).
  - By default the basis is Foundry's own token speed, the one of a token dragged across the map: `CONFIG.Token.movement.defaultSpeed` (6) grid squares per second, whatever the creature's Move (as long as it has some: see below).
  - The other basis is the creature's `system.move` (metres per round; a round is `COMBAT_ROUND_SECONDS` = 60 s), so a slow zombie is slow and a dog is fast.
  - The multiplier is always one number, set with a slider from 0.01 to 0.4 (`PATROL_SPEED_MIN`, `PATROL_SPEED_MAX`), default 0.2; it is the same slider on the Hlídkování tab and in the list of guards, and the two follow each other (owner, 2026-12-14).
  - It writes the actor's patrol style, or the style of the token when that token has one of its own, so all tokens of one actor without a style of their own share one speed.
- Random stops are configurable per alert level (owner, 2026-12-16): a checkbox "Zastávky", the chance per segment, the stop length (one number = fixed, two numbers = a random length from - to; the second field left empty is the fixed one) and "looks around while stopped".
  - A level that sets nothing follows the movement-wide `stops` and `gaze`.
- Random speed (owner, 2026-12-16): the checkbox "Náhodná" next to the speed makes every leg walk at a random multiplier between `speedMin` and `speedMax` (`rules/patrol-settings.mjs` `walkMultiplier`).
  - In the list of guards a token with a random speed shows "od [x] do [y]" (two number fields, `speedMin` and `speedMax`, the lower one always first) instead of the slider, because the slider would show the unused fixed `speed`.
- Combat is the GM's business: patrols do not react to it.
  - A paused game freezes every patrol; they go on when it is unpaused.
  - At the moment of the pause (hook `pauseGame`, director `freezeGuards`, runner `freeze()`) every walking token is stopped where it is with a move of no length: Foundry would otherwise animate the running move to its end while the patrol clock stands still, and the first cut after the pause would pull the token back to the place the clock holds.
- Intruder: any token with a player owner that is not hidden. Spotting is automatic for now (a resolver hook is kept for a roll later).
- Awareness "Hlídá": Líně, Poctivě, Horlivě (`lazy`, `diligent`, `zealous`). Each level is a full profile with its own active and passive cone (angle, range), its own stop chance, and its own reactions for the active and the passive cone (with their parameters, so the delay too).
- Reactions for now: active cone - "stop the game"; passive cone - "investigate": the guard stops, waits (3 s by default), turns its gaze to where it saw the intruder (even if the intruder has left meanwhile), then walks there at its normal speed, looks around and goes back to wandering. An active spot at any moment wins.
- After "stop the game" that guard is halted: it stays still after the game is unpaused until the GM switches it on again (list or HUD).
- A guard that is **prone** (the status prone: it fell into a pit, was knocked down) stands where it is, the running move cut, until it stands up, and then patrols again by itself; its patrol stays switched on.
  - A guard that is **asleep, unconscious or dead** (the statuses sleeping, unconscious, dead) cannot patrol any more: its patrol is switched off (the same as after "stop the game") and stays off until the GM switches it on again.
  - `PATROL_WAIT_STATUSES` and `PATROL_END_STATUSES` (config/patrols.mjs), `patrolHold` (rules/patrol-state.mjs), the director's `guards` list and `endPatrolOfDown` (foundry/patrol-director.mjs); checked on every tick, so the moment the status is set.
- Only the active GM (`game.users.activeGM`) runs the patrols; with no GM logged in nothing patrols.

## Stored data (docs/CONTRACT.md)

Actor `system.patrol` (an optional SchemaField with defaults on the creature, npc and animal models; no migration):

```
movement: { speedBasis: "foundry"|"move" ("foundry"), speed: number (multiplier, 0.01 to 0.4, 0.2),
            opensDoors: boolean (true), intangible: boolean (false),
            speedRandom: boolean (false), speedMin, speedMax (multipliers, 0.1 and 0.3),
            leash: { enabled: boolean (false), radius: number } (stored, no longer shown or used) }
gaze:     { mode: "follows"|"turns" ("follows"), sweep: "random"|"degrees" ("random"), sweepDegrees: number, turnSpeed: number (degrees per second) }
stops:    { enabled: boolean (true), minSec, maxSec (null = fixed at minSec), lookAround: boolean (true) }
awareness: "lazy"|"diligent"|"zealous" ("diligent")
profiles: { lazy|diligent|zealous: {
            active:  { angle (degrees, 0-360), range (scene units) },
            passive: { angle, range },
            stopChance (0-100, % per segment),
            stops?, gaze? (the same shapes, optional: what this level sets over the movement-wide ones),
            reactions: { active: [{ id, params }], passive: [{ id, params }] } } }
```

Default values (numbers) live in `module/config/patrols.mjs`, nowhere else.

Token flag `scarmark.patrol`: `{ active: boolean, home: { x, y }, settings?, path? }` - on/off, where it was switched on and the style of the token when it has one of its own. Everything else (heading, gaze, state, visit memory, reservations) lives only in the active GM's memory; after a reload a guard starts over from where it stands.

World setting `patrols` (boolean, default true).

## Files

| File | Folder rule | Content |
|---|---|---|
| `module/config/patrols.mjs` | values only | `PATROL_ACTOR_TYPES`, `AWARENESS_LEVELS`, `PATROL_AWARENESS_DEFAULT`, the defaults, tick, segment, arrival, time scale, direction count, reverse weight, and the reaction catalogue `PATROL_REACTIONS` (cones a reaction fits, its parameters with defaults, its label); the default reactions of the levels are built from it |
| `module/data/patrol-schema.mjs` | data | the `system.patrol` field builder, used by the three models |
| `module/rules/patrol-geometry.mjs` | pure | angle normalising and difference, point in sector, the 5 sample points of a token (centre + corners), cone test active-before-passive; points, distances and how far a ray runs inside a box or circle |
| `module/rules/patrol-walk.mjs` | pure | direction candidates, weights (heading, free distance, visits, reservation), the choice, the walk length, the visit cell, speed from the basis and the multiplier, stops, `walksThroughTraps`. Random numbers come in as arguments |
| `module/rules/patrol-state.mjs` | pure | the state machine of one guard (below) and the latch step |
| `module/rules/patrol-reactions.mjs` | pure | what each reaction does to the state: returns the next state and the side effects to perform (`{ pause: true }`, `{ halt: true }`) |
| `module/helpers/patrol-runner.mjs` | no Foundry globals (stateful) | the runtime: `createPatrolRunner(env)` with everything through `env` (now, random, pixelsPerUnit, gridSize, sceneRect, guards, intruders, moveHit, sightBlocked, trapHit, moveToken, openDoor, pause, halt; documented at the top of the file); keeps every guard's state, visit counts, latches and the reservations; exposes `tick()`, `freeze()`, `cones(id)`, `stop(id)`, `stopAll()`, `reset()`, `status()` |
| `module/helpers/patrol-way.mjs` | no Foundry globals | where a guard can walk: free distance, clear line, the next location, the way round obstacles |
| `module/helpers/patrol-behaviour.mjs` | no Foundry globals | timed state changes, looking around, the gaze, settings changed during a walk |
| `module/foundry/patrol-director.mjs` | Foundry | the adapter: builds the env from the canvas (testCollision for movement and sight, door state, trap regions via testPoint, token.update with animation, pauseGame, halt via setPatrolActive), the interval and the patrol clock, `canPatrol`, `patrolTokens`, `isPatrolActive`, `setPatrolActive` |
| `module/foundry/patrols.mjs` | Foundry | `registerPatrols()` (hooks canvasReady, canvasTearDown, renderTokenHUD, getSceneControlButtons, each wrapped so a failure only warns) and `patrolsApi` (`game.scarmark.patrols`); the world setting is in `foundry/settings.mjs` |
| `module/rules/patrol-settings.mjs`, `module/helpers/patrol-settings.mjs` | pure / Foundry | the style a token patrols with (defaults, actor, token), one reaction parameter changed; `canPatrol`, `patrolSettings`, the token's own style written and removed |
| `module/sheets/patrol-token-editor.mjs`, `templates/dialogs/patrol-token.hbs` | display | the patrol style of one token, opened from the list |
| `module/view/patrol-view.mjs` | pure | view model of the tab and of the list |
| `module/sheets/patrol-tab.mjs`, `templates/actor/parts/patrol.hbs` | display | the header checkbox and the tab "Hlídkování" (`PatrolTabMixin`, `PATROL_SHEET_TABS`), the writer of reaction parameters, `openPatrolSheet` |
| `module/sheets/patrol-list.mjs`, `templates/dialogs/patrol-list.hbs`, `css/dialogs/patrol-list.css` | display | the list of the scene's guards (the Gear tab's list partial) |
| `module/helpers/patrol-cones.mjs` | workflow | drawing the cones for the GM (canvas graphics, never for players) |
| `module/helpers/patrol-traps.mjs` | workflow | which traps are in the way of a guard: one it knows that cannot be passed |
| `module/helpers/pixi-shapes.mjs` | workflow | the circles, lines, sectors and text of the cones and path dots, drawn with PIXI 7 or 8 (Foundry 14 has 8; the calls `beginFill` and `lineStyle` of PIXI 7 are gone there) |
| `module/rules/patrol-path.mjs`, `module/rules/patrol-route.mjs` | pure | the path: normalising the stored path, none / one / route, the next location (back and forth, circle), the nearest, the letters; route finding (A* over the grid with a `passable` test from the caller, then straightened) |
| `module/helpers/patrol-path.mjs`, `module/helpers/patrol-path-markers.mjs` | Foundry | the path flag (add, remove, move, copy, options); the GM-only dots on the map, dragging, removing, the click that places a location and the click that copies the path |
| `module/view/patrol-path-view.mjs` | pure | view model of the path section of the tab |

## Styles of the library NPCs (2026-12-16)

The 78 NPCs and animals of the `actors` compendium have a stored style in `system.patrol` so ticking Hlídkuje on one finds a sensible style on the Hlídkování tab, not the bare defaults.

- The library NPCs in the packs each have a complete style by role: strážný, velitel, chasa, zvěd, lovec, lupič, zabiják, rytíř, civilista, stařec, ožralec, zvíře, mazlíček.
- A role sets the alert level, the speed, doors, gaze, stops and a factor of the cone ranges (the table `ROLES` in the macro; the name of each NPC is in `ROLE_OF`).
- The reactions stay the defaults.
- A new NPC in the library is a civilian until it is added to the table.
- The values are proposals for the GM to change.

## Path

Owner request 2026-12-16. The GM can give a token locations to patrol between, set by clicking on the map.

- They belong to the token (flag `patrol`, key `path`: `{ points: [{ x, y }], loop: "backForth"|"circle"|"random", diameter, random? }`; points are centres in scene pixels, `diameter` is in scene units, default 6), never to the actor's style.
- Pure rules: `rules/patrol-path.mjs`; flag writes: `helpers/patrol-path.mjs`; dots on the map and placing: `helpers/patrol-path-markers.mjs`; tab section: `view/patrol-path-view.mjs`, `templates/actor/parts/patrol.hbs`, `sheets/patrol-tab.mjs`.

- The Hlídkování tab has a "Trasa" section for one token: the selected token of the actor, else its first on the scene.
  - A switch of two buttons, "Náhodně" / "Po trase" (`random` in the path; the list of guards has the same switch as an icon, clickable only when the token has locations), says whether the token follows its locations or wanders freely (they are kept).
  - With "Po trase" the section shows the locations as chips (A, B, C, each with a x to remove it) and "Add location"; with three or more a second switch picks back and forth, circle or random (any other location, drawn each time); with one location a field for the diameter of its circle.
  - "Add location" asks the GM to click on the map (one click, Escape cancels); the location is added at the end of the list (A, B, C, ...).
  - Every location can be removed (the cross on its chip in the tab, or a right click on its dot on the map) and moved (drag its dot).
- "Copy to another token" (a link at the right end of the title line of the Trasa, Pohyb and Hlídá boxes; in Trasa shown when the token has locations) asks the GM to click tokens on the map:
  - Each clicked token that can patrol gets a complete copy of the path (locations, loop, diameter, random; its own old path is replaced), or of the movement section (`movement`), or of the alert section (the level, the settings of all three levels).
  - The latter two give the target a style of its own with that section replaced (`helpers/patrol-settings.mjs` `copyStyleSection`).
  - It goes on until Escape (`helpers/patrol-path-markers.mjs` `beginCopying`).
- The dots are drawn for the GM only: for every token with a route, and only while the list of guards is open (the icon of the token controls on the left): closing the list hides every route and ends a placing or copying that is going on.
  - "Add location" and "Copy to another token" on the tab open the list first, so the dots are in view.
  - The eye of the list shows the cones only.
  - Lines join them; one location is drawn as its circle.
- No location, or the path switched to random: the ordinary wandering.
  - One location: the token wanders inside a circle of the given diameter around it (it first walks into the circle when it stands outside).
  - Two or more: it walks from one to the next, starting with the one nearest to it; at two it goes a-b-a-b; at three or more the GM picks "back and forth" (a-b-c-b-a-b-c) or "circle" (a-b-c-a-b-c).
- Walking to a location: straight when the way is free (a closed door it may open does not block).
  - Otherwise the guard plans a route (`rules/patrol-route.mjs`: A* over a grid of one-square steps from where it stands, each step tested with the same wall, locked door and trap rays as walking, then straightened to its corners; the search gives up after 1500 nodes) once per leg and walks it corner by corner.
  - If something unforeseen stops it (another guard, a door that was closed) it feels its way for a few steps and plans again, at most every `PATROL_REPLAN_MS`.
  - No route (a sealed room, or too far to search): it feels its way towards the location as a random walk.
  - A location is reached within `PATROL_ARRIVAL_SQUARES`.
  - The planning runs on the active GM's client and takes a few milliseconds.
- Reactions work as before: an investigation takes the guard off its route, and afterwards it goes on to the location it was heading for. Random stops (stop chance) happen between segments on a route too.

## Settings of a token

The style a token patrols with is worked out in two steps, both in `rules/patrol-settings.mjs`: `patrolSettingsOf` (the merge, kept whole: this is what is stored, copied and shown) and `effectiveSettings` (what a guard walks with: `stops` and `gaze` replaced by those of its alert level; the director applies it, the tab view too).

- Never store the result of `effectiveSettings`: it would turn the level's values into the fallback of every level.
- The merge (Foundry side: `helpers/patrol-settings.mjs` `patrolSettings(token)`): every default of `config/patrols.mjs`, the actor's `system.patrol` over it, the token's own `settings` over that (objects merge key by key, numbers, strings and lists are replaced).
- The runner, the cones and the trap trigger (Nehmotnost) all read it, never `system.patrol` directly.

- The token editor (`sheets/patrol-token-editor.mjs`, `templates/dialogs/patrol-token.hbs`, opened from the list) shows the same fields as the actor's tab.
  - The first change copies the whole effective style into the token's flag `patrol.settings` (a later change of the actor's style no longer reaches that token).
  - "Back to the actor's style" removes the copy.
  - "Actor's style" opens the actor sheet on its tab.
  - Writes of one window go one after the other, each from what the one before left.
- Not part of a style: whether the token patrols (`active`) and where it was switched on (`home`, stored for the contract, read by nothing since the leash went).
- Unlinked tokens: the flag lives on the token itself, so it is per token anyway; the actor's style is that of the token's actor (its delta).

## Runtime

Switching a guard off stops it at once: `runner.stop(id)` cuts the running move where the token is (a move of no length, as at a pause) and forgets the guard (a tick still waiting for a door when it happens does nothing more).

- `setPatrolActive(token, false)` calls it before the flag is written, All stop does it for every guard together (`stopAll`), a guard whose flag was cleared on another client is stopped by the next tick, and switching the world setting off stops them all (`runner.stopAll`).
- Without the cut a switched-off token walked on to the end of its segment, seconds later.
- What still waits for the next step by design: a new speed, alert level or route.

- A tick every `PATROL_TICK_MS` (250 ms). Nothing runs when the setting is off, the user is not the active GM, the game is paused, or there is no canvas. The runner's time is a patrol clock (`createPatrolClock`) that stands still while the game is paused, so a stop, a delay or a segment goes on after the pause where it was.
- Movement in short segments (`PATROL_SEGMENT_SQUARES`, 1.5 grid squares): each segment is one `token.update({ x, y }, { animation: { duration }, scarmarkPatrol: true })` to its end, the animation lasting the whole segment.
  - Between two updates the runner knows the true position from the segment start, end and time; a reaction that stops the guard cuts the segment (a move to where it is, duration 0).
  - The token's rotation is not changed: its art may face any way; the cones show the gaze.
- Speed in pixels per second = multiplier x the basis: "foundry" = `CONFIG.Token.movement.defaultSpeed` x the grid size (`env.tokenSpeed`); "move" = Move x `distancePixels` / `COMBAT_ROUND_SECONDS` x `PATROL_TIME_SCALE` (30): at multiplier 1 a creature walks its Move in 2 real seconds.
  - A token whose Move is 0 (no legs, or held fast by a trap that sets Move to 0) stays still on either basis, a walk in progress is cut where it stands, and it still looks and turns (owner, 2026-12-16).
  - A stored multiplier of 0 is standing still too, never raised to the slider's minimum.
- Errors: every tick per guard is in try/catch; an error halts that guard only, warns once in the console and tells the GM.
  - The guards of a tick go on side by side, and a token move is sent without being waited for: the runner knows where the guard is by its segment.
  - A guard waits for its last move only until its segment ends plus `PATROL_MOVE_GRACE_MS` (3 s); a move Foundry has not finished by then is told once in the console ("has not finished the move") and the guard walks on from where its token stands, so a move that never answers no longer freezes the guard.
  - A move that fails stops that guard like any error.
  - `game.scarmark.patrols.status()` shows on the GM's client whether the director runs, whether this is the active GM, and per switched-on token its state, the rest of its segment and how long its last move has been waiting (`console.table(game.scarmark.patrols.status().guards)`).

## Movement

1. Look in `PATROL_DIRECTIONS` (16) directions from the token's centre. For each, the free distance to the nearest of: a movement wall (`CONFIG.Canvas.polygonBackends.move.testCollision`, mode "closest"; three parallel rays, the centre and half the token's radius to each side, ending half a radius before the wall, so the token's middle never crosses a wall), a trap region (sampled along the same rays), the scene rectangle (the whole token inside), another guard (where it is and the rest of its segment). Intangible skips walls and traps, never the rest.
2. Weight of a direction = closeness to the current heading (never below `PATROL_REVERSE_WEIGHT` for the way back) x free distance x how little its target cell was visited (a grid of 3 x 3 squares) x 0 when it ends within a square of another guard's reserved end.
3. Draw one by weight, walk a random part of its free distance (at least one segment). Reserve the end point. When the nearest thing is a closed unlocked door and the guard opens doors, the segment ends just before it and the door is opened there (`ds: OPEN`); the next segment goes through, and the guard closes the door behind itself once it is past (see Decisions).
4. After each leg: when the stops are on, with the profile's stop chance, stand for `minSec`-`maxSec` seconds (a fixed time when they are the same) (looking around when `lookAround`).

The corner case: in a dead end only the way back has free distance, so it wins on its own.

## Vision and detection

- Gaze angle: "follows" = heading; "turns" = heading + an offset that sweeps within +-`sweepDegrees` (or a random range) at `turnSpeed`. While stopped with look around, the head sweeps whatever the mode.
- Each intruder in reach of the longer cone: its 5 sample points are tested against the active cone, then the passive cone (angle and range from the active profile; passive = passive cone minus active cone), each point also against sight walls (`polygonBackends.sight.testCollision`, skipped when intangible). Any point in the active cone = "active"; else any in the passive = "passive".
- Latch: a reaction fires once per intruder and cone; it re-arms when that intruder leaves that cone.

## State machine

```
walking -> stopped -> walking
walking|stopped --passive--> suspicious (stands, waits the delay)
suspicious -> looking (gaze turns to the last seen point)
looking -> investigating (walks to the last seen point at normal speed)
investigating -> arrived (within PATROL_ARRIVAL_SQUARES) -> stopped (looks around) -> walking
investigating, the way blocked or Move 0 -> stopped (looks around) -> walking
any --active--> the active reactions (stop the game) -> halted
halted: still; the token's flag is switched off; the GM switches it on again
```

## Reactions

A catalogue in `config/patrols.mjs` (id, cones it fits, parameter defaults, lang key) and the behavior in `rules/patrol-reactions.mjs` (id -> function of the state and the sighting, returning the next state and side effects). A new reaction is one catalogue entry, one function and its lang keys (its label and `SCARMARK.Patrol.Reaction.<param>` per parameter); the tab makes a number field per parameter. A stored reaction that does not fit its cone is neither shown nor run. Choosing which reactions a cone has (adding, removing) has no UI yet: each level has the default ones.

- `pauseGame` (active): side effects `pause` (reuses `pauseGame` of helpers/region-triggers.mjs) and `halt`.
- `investigate` (passive), parameter `delaySec` (3): the suspicious -> looking -> investigating path above; looking turns the head at `turnSpeed`.

## Traps

`helpers/trap-trigger.mjs` (and nothing else of the region triggers) skips a token whose patrol is active and intangible (`walksThroughTraps`, rules/patrol-walk.mjs): a guard with Nehmotnost never sets a trap off.

- What the guard does with a trap depends on whether it knows it (`knowsTrap`, helpers/trap-knowledge.mjs: its actor is in the trap's `knownBy`, or a user is whose creature it is: the GM's for every creature no player owns, a player's for the actors they own).
- A guard that knows a trap walks over it as if it were not there and it does not go off (`handleTrapEvent` returns early for anyone who knows the trap).
- But a trap with `passable` off ("Lze přejít, když o ní někdo ví" unticked: a pit with spikes) is an obstacle it walks around (the director leaves a region out of `trapHit` unless `trapStopsGuard`; `trapHit` gets the guard's id).
- A trap the guard does not know is no obstacle: it walks into it and the trap goes off as for any token, with the trap's own notice and avoid rolls (the perception roll is the trap's, the patrol does nothing for it).
- The one who placed a trap is in `knownBy` from the start (`User.<id>`, and their character when they have one) and the GM can take them off on the trap sheet: a GM who takes themself off makes their creatures walk into the trap.

## UI

- Actor sheet (creature, npc, animal): a GM-only checkbox "Hlídkuje" in the header.
  - When ticked, the GM-only tab "Hlídkování" with three boxes (owner, 2026-12-16), each with "Zkopírovat jinému tokenu" at the right end of its title line:
  - Trasa (above).
  - Pohyb (the compact speed slider, the checkbox Náhodná that turns it into two numbers from - to, the basis of the speed, opens doors, Nehmotnost).
  - Hlídá (three buttons Líně / Poctivě / Horlivě that say which level is being edited - the one the guard is on is marked with a dot, another one is edited without changing the guard, and "Použít tuto úroveň" makes it the one in use - and under them everything of the edited level: the two cones side by side, each with its angle slider and a Dosah number with - and + buttons, and its reactions; the gaze; the checkbox Zastávky with, when ticked, the chance, the stop length and "looks around").
  - Bounded numbers are sliders with their value beside them (the speed, both cone angles, the head sweep, the stop chance; the angles with a wedge that shows them, the sweep's twice its number); unbounded ones are number fields, the cone's reach and the turning speed with - and + buttons (`wireSteppers`).
  - Follows docs/VISUAL-STANDARDS.md.
- The scope is said on hover: Pohyb and Hlídá have an (i) that tells whether the style is the actor's (every token without a style of its own follows it) or the token's only (the style window); the window shows "Vlastní styl" or "Styl aktéra" as a short label, and a row of the list that has a style of its own carries a small sliders icon. Every icon-only control has an aria-label.
- Token HUD (GM, a token of the three types): button `fa-person-walking-arrow-loop-left`; a click switches that token's patrol on or off (the button is lit while it patrols). A token walks once it is switched on here or in the list.
- Token controls: the same icon (`addTokenTool`); opens the list of every creature, NPC and animal token on the current scene.
  - A click on a name pans to the token.
  - The walking man switches the patrol (lit while it patrols, crossed and dim while it stands).
  - The bar above the rows has "Všichni stát" (every patrolling token, no selection needed) and the eye.
  - A row is: the walking man, the token and its name, the speed slider (0.01 to 0.4, usable while the token stands; for a random speed "od x do y" instead; switched off while the token walks at random speeds, its tab sets them), the route icon (a shuffle = wanders at random, a route = follows its path; a click switches, dim and dead without locations), the alert icon (a bed, a shield, a warning; a click goes to the next level) and the gear that opens the actor's sheet on its Hlídkování tab.
  - The slider of the row is the speed multiplier of the patrol, the same value as the slider on the Hlídkování tab (it writes the actor's style, or the token's own style, so it takes effect with the guard's next step and is saved when the slider is released).
  - A right click on a row opens the patrol style of that token (below).
  - The eye in the list's header shows or hides the cones (crossed while shown).
- Changes while a guard patrols take hold at once: the director reads the settings again every tick, and the runner compares what it drew its walk, stop and sweep with:
  - A change of the movement (speed, basis, doors, intangible) or of the path cuts the walk where the guard stands and the next leg uses the new values (the route is planned again from the nearest location).
  - A change of the stops draws a stop in progress again from now.
  - A change of the gaze draws the sweep again.
  - The alert level and the cones are read live.
- Every route has a colour of its own, picked once and kept (`color` in the path flag, owner 2026-12-16): the first location gives the route the first of eight hand-picked bright colours that no other route of the scene uses (then golden-angle hues, never red), so no two routes look alike however many there are, and adding or removing other routes never recolours it.
  - A copied path keeps the colour of its target.
  - A route from before colours were stored gets the colour it showed (its place among the routes) written into it the first time the markers are drawn.
  - The dots, lines and circle of its path on the map have it, and in the list a dot after the name and the lit route icon of a token with a path (`routeColor(tokenId, routeIds, stored)`, `pickRouteColor(used)` in rules/patrol-path.mjs).
- Cones are drawn for the GM only: passive lighter, active darker. The eye that shows or hides them (and the path markers) stands in a bar above the rows of the list, not in the header row of the columns, so it is always there.
- The path section "Trasa" is in the Hlídkování tab of the actor sheet and in the style window of a token (right click on a row of the list); see "Path".

## Tests

- `tests/patrol-geometry.test.mjs`, `tests/patrol-walk.test.mjs`, `tests/patrol-state.test.mjs`, `tests/patrol-reactions.test.mjs`, `tests/patrol-schema.test.mjs`, `tests/patrol-view.test.mjs`: the pure parts (angle wrap at 0/360, active before passive, dead end weights, the trap skip, schema defaults, view models, empty or old data).
- `tests/patrol-settings.test.mjs`: the merge of defaults, actor and token style and the reaction parameter.
  - `tests/patrol-director.test.mjs`: the Foundry side with a fake canvas (Foundry token speed, two tokens of one actor with different styles, a switched-on guard walks, several guards side by side, a never answering update (the others walk, the stuck guard walks on after the grace), status, pause, not the active GM, setting off, error warning).
  - `tests/patrol-runner.test.mjs`: the runtime with a fake env and a fake clock - one move per segment at the right speed, cone ranges in units at two scales, active spot pauses and halts (and again after switching on), a guard that cannot walk still turns to look, the full passive path, an active spot while investigating, sight walls and intangible, locked and closed doors with and without Opens doors, traps, the scene rectangle with padding, a stored leash that no longer holds, random speed, stops switched off, a dead end, two guards in a corridor never overlapping, one guard's error, a busy guard skipped by the next ticks, a move that never finishes held only for the grace, a move that fails later, switching off and old data.
- `tests/patrol-helpers.test.mjs`: the path flag writers, the alert level, the copy of a section, the token's own style.
  - `tests/patrol-wiring.test.mjs`: the - and + buttons, the copy buttons, the path controls, and the copy and place flows on the map with a fake canvas.
  - `tests/patrol-alert-route.test.mjs`: what an alert level sets over the movement-wide stops and gaze, the next level, the random speed, the route mode, the rows of the list and the boxes of the tab.
- `tests/patrol-traps.test.mjs`: who knows a trap and which traps are in a guard's way.
  - `tests/patrol-path.test.mjs`: the path rules, the view model, the runner on a route (two locations, back and forth, circle, nearest first, a wall with a gap, one location behind a wall, none), copying a path.
  - `tests/patrol-route.test.mjs`: route finding.
  - `tests/patrol-doors.test.mjs`: closing doors behind the guard.
  - `tests/pixi-shapes.test.mjs`: the drawing helpers against fake PIXI 7 and 8 graphics.
- In Foundry: docs/SMOKE_TEST.md "Patrols" (what the env members do against the real canvas cannot be run in Node).

## To do (owner, 2026-12-14)

Not built. Each item changes what the sections above say today, so change those in the same piece of work.

- ~~GM traps do not stop a guard~~ Built 2026-12-16: the flag `placedBy` (the user who put the trap on the map), the field `passable` on every trap, see Traps.
- ~~Player traps affect a guard~~ Done 2026-12-16 as who-knows: a guard that does not know a trap walks into it and the trap's own rolls decide (docs/TRAPS.md).
- **Paths made of dots.** The GM puts numbered dots on the map (1, 2, 3 ...; Foundry Notes are the candidate, they are pins the GM already knows) and a guard walks them in order and finds its own way between them. Pieces:
  - Link dots to a guard (a flag on the note, or a field on the Hlídkování tab).
  - A third way of choosing the next leg in `helpers/patrol-runner.mjs` `startSegment`, next to "investigating" and "wander": walk to dot N, go on to N+1 on arrival, loop or turn back at the end.
  - Finding the way around walls: first check in Foundry whether `Token#findMovementPath` routes a token around walls and through doors; if it does, ask it for the route and walk the corners with the existing segment code. If not, write a grid search over walls, doors and traps.
  - After an investigation the guard goes back to the dot it was heading for (today it goes back to wandering).
  - A stored field for the path: add it to docs/CONTRACT.md and recapture the schema snapshot on purpose.
  - Think through what the guard does on the unexpected, and write the answer down before building: a closed door (opens it when it may, as today; a locked one: wait, skip the dot, or give up and wander?), a dot it cannot reach, a dot inside a wall or a trap, a token or object standing on the route, a route that stays blocked (a time limit, then what?), a scene whose dots were moved or deleted.
- **Guards pass each other.** Two guards do not block each other: they can walk through one another and stand on the same spot. Today the end point of a walk is reserved and no other guard ends a walk within one square of it (the `reservations` of `helpers/patrol-runner.mjs`, the `reserved` argument of `directionWeight` in `rules/patrol-walk.mjs`), which also makes two guards hold each other up in a corridor. Remove the reservation (and `isReserved` in the runner), the test of "two guards in a corridor never overlapping" in `tests/patrol-runner.test.mjs`, and the sentence about it in Movement. Check that the active spot and the visits grid do not depend on it.

## Later

- "Tichý krok": a hidden token gets a prompt to roll against the guard's passive perception.
- Awareness changing in play (a passive spot raising Líně to Poctivě).
- A guard raising the alarm for the others.
- GM points of interest a guard visits more often.
