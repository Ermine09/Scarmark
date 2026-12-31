/** Timings and sizes of the user interface (not game rules). Pure data. */

/** A click counts as a plain click when it is released within this many ms and px of where it started. */
export const CLICK_MAX_MS = 400;
export const CLICK_MAX_PX = 6;

/** The sheet of a stackable item opens this long after a click, so a second click (a stack split) can cancel it. A split waits this long for a third click (a merge). */
export const OPEN_DELAY_MS = 350;
export const SPLIT_DELAY_MS = 450;

/** Scroll positions are put back at once, after two frames, and again after this long (late layout). */
export const SCROLL_RESTORE_MS = 100;

/** A new dialog focuses its first control after this long. */
export const DIALOG_FOCUS_DELAY_MS = 50;

/** The icon of each tab of an actor sheet (Font Awesome, as Foundry ships it). A narrow sheet shows the icons instead of the names before it folds the tabs into a menu (sheets/adaptive-view.mjs); a tab with no icon here keeps its name. */
export const TAB_ICONS = {
  journal: "fa-solid fa-book-open",
  profile: "fa-solid fa-user",
  skills: "fa-solid fa-graduation-cap",
  esoterics: "fa-solid fa-hat-wizard",
  combat: "fa-solid fa-swords",
  armor: "fa-solid fa-shield-halved",
  gear: "fa-solid fa-sack",
  containers: "fa-solid fa-suitcase",
  effects: "fa-solid fa-sparkles",
  contents: "fa-solid fa-box-open",
  trap: "fa-solid fa-skull-crossbones",
  patrol: "fa-solid fa-person-walking-arrow-loop-left",
  goods: "fa-solid fa-store",
  sells: "fa-solid fa-coins",
  buys: "fa-solid fa-hand-holding-dollar",
  keeper: "fa-solid fa-user-tie",
  services: "fa-solid fa-handshake"
};

/** Width of one column of the combat helper dialog. */
export const HELPER_COLUMN_WIDTH = 163;

/**
 * The wooden mannequin of the Armor tab and of an armor piece's coverage (sheets/mannequin.mjs). The figure and every part are cut from one picture of MANNEQUIN_SIZE, so they lie on each other as they are; a part is <slot>.png in MANNEQUIN_PATH, the slot being a figure slot of view/armor-view.mjs FIGURE_SLOTS (the figure's own left and right). Where two parts overlap at a joint, the one earlier in MANNEQUIN_SLOTS gets the pixel. The arm is the upper arm and the hand is the forearm with the hand (owner, 2026-11-28).
 */
export const MANNEQUIN_PATH = "systems/scarmark/artwork/mannequin/";
export const MANNEQUIN_SIZE = { width: 502, height: 1482 };
export const MANNEQUIN_SLOTS = ["head", "neck", "belly", "shoulder-left", "shoulder-right", "arm-left", "arm-right", "hand-left", "hand-right", "hip-left", "hip-right", "thigh-left", "thigh-right", "shin-left", "shin-right", "chest"];

/** A pixel of a part's picture at least this opaque (0-255) is a pixel of that part. */
export const MANNEQUIN_ALPHA_MIN = 24;

/** On the Armor tab a part is tinted (--sm-mannequin-tint) as deep as the number of layers that still protect it, 0 to MANNEQUIN_LAYERS_MAX (more count as the most): MANNEQUIN_SHADES[layers] (owner, 2026-11-28: back from the red to green colors to the one tint). */
export const MANNEQUIN_LAYERS_MAX = 4;
export const MANNEQUIN_SHADES = [0, 0.3, 0.48, 0.66, 0.8];

/** With a damage aspect picked under the figure, a part is tinted by its protection against it: MANNEQUIN_PROTECTION_FULL or more is the deepest shade, less is that much lighter, 0 is not tinted. */
export const MANNEQUIN_PROTECTION_FULL = 12;

/** How strongly the mannequin tints a part (0-1) on an armor piece when the piece covers it, and under the pointer. */
export const MANNEQUIN_COVERED = 0.5;
export const MANNEQUIN_POINTED = 0.55;

/** The item types whose sheet has no icon in its header (the Injury sheet shows the name only): their tooltip shows no icon either. Keep it in step with the sheets (docs/VISUAL-STANDARDS.md, "Icons of an item"). */
export const ITEM_TYPES_WITHOUT_ICON = ["injury"];

/** The longest name the combat panel shows in full beside "Na tahu:" (view/combat-panel-view.mjs shortName). */
export const PANEL_NAME_LENGTH = 13;
