# Sejmi elfa

A mini game: the player picks a skill (Ranged Combat or Close Combat, the armed one), clicks on the picture to aim and shoots. The skill roll decides how far from the aim point the shot lands, the masks decide what it hit, and the points follow.

The game of the challenges (scripts/games/sejmi-elfa.js, the dice button among the token controls, then "Sejmi elfa"):

- Every player takes 3 shots (`CHALLENGE` in `config.mjs`), all at once and each at their own pace (nobody waits for the others between shots).
- Each plays in their own window (one window for all three; the buttons Přiblížit/Oddálit zoom the picture, `ZOOM` in `config.mjs`).
- A player has `CHALLENGE.seconds` (120) to aim and `resultSeconds` (30) to look at the result.
- The roll is made on the challenger's client. The three shots of a player go to the chat in one card at the end.
- The most points win; the stake and the results are the system's.
- A player who closes the window leaves the game and ranks last.
- The game saves its state after every shot and goes on after a reload.
- The window is the question `aim` of `game.scarmark.challenges` (docs/GAME_MACROS.md), answered here by `challenge.mjs`.

Played alone, without a challenge: start it with the macro in `macro.js` (a Script macro; select a token or have a character assigned first). Not tried in Foundry yet.

## How a shot goes

1. d100 against the skill (ESL + effect modifiers, the same target as a skill test; the usual test card is posted to the chat).
2. The outcome decides where the shot can land (`SCATTER` in `config.mjs`). `S = 25 x (1 - target / 200)` is the radius of the circle of a success (about 21 px for a target of 30, 13 px for 95). Critical success: exactly where aimed. Success: anywhere in that circle. Failure: outside that circle, up to twice its radius. Critical failure: 150-260 px away and no points: the hit does not stick, and one of the texts of `FUMBLE_TEXTS` (per skill: the bolt bounced off, the knife fell to the floor) is told instead of the part.
   The shots crowd round the aim: the distance is `inner + (outer - inner) x random ^ p`, with `p = 0.5 + 5 x (target / 100) ^ 5`. A beginner (p about 0.5) lands anywhere in the circle, a master (target 95, p about 4.4) is mostly on the aim. Aiming at the middle of the eye, a target of 95 hits it 86 % of the time, 90 79 %, 70 47 %, 50 22 %, 30 10 %. The ear tips (about 10 px wide) are harder: 95 hits the left one 83 % and the right one 79 % of the time. The face is safe from a target of 90 up (the circle of a failure is under the 35 px to the nearest hair).
3. The masks are read at the landing place: the first part of `PARTS` whose mask is opaque there counts. A red rhombus marks the place.

## Changing the numbers

Everything is in `config.mjs`: the points of each part (`PARTS`, which is also the order the masks are checked in: small parts before the big ones that contain them), the radii, the rhombus, the opacity from which a mask counts, the skills and the texts. The calculations are in `rules.mjs` (tested in `tests/sejmi-elfa.test.mjs`), the window in `game.mjs`.

## Points

By difficulty: ear tips 15 (small and hard to hit), eye 10, smile 8, ears 6, buckle 6, neck 5, belt 5, face 4, pouch 3, hand 2, hair 2, cloak -1 (loses a point), legs 1, body 1, the rest of the elf 0, the board 0, off the board 0.

## Pictures

`art/background.png` is the picture shown; the other files are the masks (the same size, 811 x 1938, semi-transparent where the part is). Names are ASCII copies of the originals in Downloads/sejmi elfa (oko = eye, uši = ears, špičky uší = ear-tips, úsměv = smile, přezka = buckle, krk = neck, opasek = belt, obličej = face, tašvice = pouch, ruce = hands, vlasy = hair, plášť = cloak, nohy = legs, tělo = body, Layer 3 = elf, deska = board).

## Files

- `config.mjs`: every number and text (points, spread, shots, texts).
- `rules.mjs`: the calculations (pure, tested in `tests/sejmi-elfa.test.mjs`).
- `pictures.mjs`: loads the pictures and reads a mask at a place.
- `shot.mjs`: one shot: rolls the skill, lands it, scores it, posts the card.
- `window.mjs`: the window to aim in.
- `sejmi-elfa.js` (one level up): the game of the challenges.
- `game.mjs` and `macro.js`: the game played alone, without a challenge.
- `challenge.mjs`: the part that runs on each player's client in a challenge.
