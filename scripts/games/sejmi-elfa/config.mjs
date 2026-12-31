/**
 * Sejmi elfa ("Take down the elf"): every number and text of the game, so the points and the accuracy can be changed here and nowhere else. Pure data, no Foundry globals.
 *
 * Coordinates and sizes are in pixels of the image (811 x 1938), not of the window.
 */

/** The picture shown to the player, and its size. */
export const IMAGE = { file: "background.png", width: 811, height: 1938 };

/** The skills the player can choose from (keys of module/config/skills.mjs): ranged combat and armed combat (the system's Close Combat). */
export const SKILLS = ["ranged-combat", "close-combat"];

/**
 * How far from the aim point the shot lands. The shot lands in a ring around the aim point (a success: a full circle) and the roll decides which:
 * - critical success: exactly on the aim;
 * - success: within `success` pixels, for a skill of 0; a better skill shrinks it (rules.mjs successRadius: times 1 - skill target / 200);
 * - failure: outside the circle of a success, up to `failure` times its radius;
 * - critical failure: between `fumble.min` and `fumble.max` pixels from the aim, whatever the skill (it scores nothing, see FUMBLE_TEXTS).
 * `focus` is how much the shots crowd round the aim point (rules.mjs focus): an exponent of `base + extra x (skill target / 100) ^ power`. At 0.5 the shots are spread evenly over the circle, the higher it is the more of them land close to the aim. It is steep on purpose: a beginner is as scattered as it gets, a master (target 95) is nearly pinpoint on a success.
 * Because a failure is at most twice the radius of a success, a master (target 90 or better, a radius of at most 28 px) who aims at the middle of the eye cannot leave the face on a success or a failure (the nearest hair is 35 px away).
 */
export const SCATTER = {
  success: 25,
  failure: 2,
  fumble: { min: 150, max: 260 },
  focus: { base: 0.5, extra: 5, power: 5 }
};

/** A critical failure scores nothing: the hit does not stick. One of these is told, by the skill that was used. */
export const FUMBLE_TEXTS = {
  "ranged-combat": ["Šíp se odrazil a odlétl někam jinam.", "Šipka nezabrala a spadla na zem.", "Střela se zasekla v prknech vedle a elf se jen ušklíbl."],
  "close-combat": ["Nůž nezabral a spadl na zem.", "Čepel sklouzla po prknu a zasekla se jinde.", "Zbraň ti vyklouzla z ruky a odlétla stranou."]
};

/** The challenge game (scripts/games/sejmi-elfa.js): the shots of each player, the seconds a player has to aim one, the seconds the result of a shot stays in the window, and the seconds a window waits for the next shot (the others are still aiming) before it closes by itself. */
export const CHALLENGE = { shots: 3, seconds: 120, resultSeconds: 30, idleSeconds: 300 };

/** The zoom of the picture: how many times it is larger than the window fits (a click on the eye needs it larger), the steps of the buttons, and the place of the picture (pixels of the image) the view centres on when there is no aim yet (the head of the elf). */
export const ZOOM = { steps: [1, 2, 3], centre: { x: 405, y: 400 } };

/** The rhombus drawn around the place the shot landed: half of its diagonal, the width of its line, its colour. */
export const RHOMBUS = { half: 18, lineWidth: 4, color: "#c1121f", fill: "rgba(193, 18, 31, 0.25)" };

/** The opacity (0-255) from which a pixel of a mask counts as part of it. The masks are semi-transparent (the board one is only 28), so this is low. */
export const MASK_ALPHA_MIN = 8;

/**
 * The parts of the picture and the points each is worth: the smaller the part, the more (-1 to 15; the cloak costs a point, so a game of three shots is -3 to 45). The masks are checked in THIS ORDER and the first one the shot is inside of counts, so the small parts go before the big ones that contain them (the eye before the face, the face before the elf). `file` is a mask in art/.
 */
export const PARTS = [
  { key: "eye", file: "eye.png", label: "Oko", points: 10 },
  { key: "ear-tips", file: "ear-tips.png", label: "Špičky uší", points: 15 },
  { key: "smile", file: "smile.png", label: "Úsměv", points: 8 },
  { key: "ears", file: "ears.png", label: "Uši", points: 6 },
  { key: "buckle", file: "buckle.png", label: "Přezka", points: 6 },
  { key: "neck", file: "neck.png", label: "Krk", points: 5 },
  { key: "belt", file: "belt.png", label: "Opasek", points: 5 },
  { key: "face", file: "face.png", label: "Obličej", points: 4 },
  { key: "pouch", file: "pouch.png", label: "Váček", points: 3 },
  { key: "hands", file: "hands.png", label: "Ruka", points: 2 },
  { key: "hair", file: "hair.png", label: "Vlasy", points: 2 },
  { key: "cloak", file: "cloak.png", label: "Plášť", points: -1 },
  { key: "legs", file: "legs.png", label: "Nohy", points: 1 },
  { key: "body", file: "body.png", label: "Tělo", points: 1 },
  { key: "elf", file: "elf.png", label: "Elf (okraj)", points: 0 },
  { key: "board", file: "board.png", label: "Prkno", points: 0 }
];

/** Where a shot that is on no mask lands (outside the board). */
export const MISS = { key: "miss", label: "Vedle", points: 0 };

/** What the player reads. */
export const TEXTS = {
  title: "Sejmi elfa!",
  pointsTable: "Body za zásah",
  skill: "Dovednost",
  character: "Postava",
  shots: "Střely",
  total: "Body celkem",
  aimHint: "Klikni na obrázek, kam chceš mířit.",
  aimed: "Míříš. Klikni jinam pro změnu, nebo vystřel.",
  fire: "Vystřelit",
  again: "Další pokus",
  continue: "Pokračovat",
  waitingOthers: "Čekej na ostatní hráče...",
  zoomIn: "Přiblížit",
  zoomOut: "Oddálit",
  rolling: "Hází se...",
  noActor: "Vyber žeton nebo si nastav postavu, která střílí.",
  noSkill: "Postava {name} nemá dovednost pro tuto hru (boj na dálku nebo boj zblízka).",
  maskFailed: "Nepodařilo se načíst obrázek hry.",
  hit: "{part}: {points} b.",
  miss: "Vedle: 0 b.",
  chatTitle: "Sejmi elfa",
  chatShot: "Střela {n} - {skill}",
  chatSkippedTitle: "Střela {n}",
  chatSkipped: "Střela {n}: nestřílí, 0 b.",
  chatResult: "Zásah: {part} - {points} b. (střela dopadla {distance} px od zaměřeného místa)"
};
