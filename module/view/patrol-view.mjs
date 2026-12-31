/**
 * View models of patrols (docs/PATROLS.md "UI"): the patrol tab of an actor sheet (templates/actor/parts/patrol.hbs) and the list of guards (templates/dialogs/patrol-list.hbs). Missing data falls back on the defaults of config/patrols.mjs.
 */
import { AWARENESS_LEVELS, PATROL_AWARENESS_DEFAULT, PATROL_SPEED_MIN, PATROL_SPEED_MAX, PATROL_PROFILES, PATROL_MOVEMENT_DEFAULTS, PATROL_GAZE_DEFAULTS, PATROL_STOPS_DEFAULTS, PATROL_REACTIONS } from "../config/index.mjs";
import { clampSpeed, nextAwareness, effectiveSettings } from "../rules/patrol-settings.mjs";
import { routeMode, routeColor } from "../rules/patrol-path.mjs";

/** The icon of each alert level (the list of guards, the patrol tab): a sleeper, a shield, a warning. */
const ALERT_ICONS = { lazy: "fa-bed", diligent: "fa-shield-halved", zealous: "fa-triangle-exclamation" };

/** The limits of the speed sliders (the patrol tab, the list of guards). */
export const SPEED_SLIDER = { min: PATROL_SPEED_MIN, max: PATROL_SPEED_MAX, step: 0.01 };

/** The text next to a speed slider: the multiplier. */
export const speedText = speed => `${clampSpeed(speed).toFixed(2)}\u00d7`;

/** The text next to each kind of slider of the patrol tab (`data-patrol-slider`): the speed, an angle in degrees, a chance in per cent. */
const SLIDER_TEXTS = { speed: speedText, degrees: value => `${Math.round(Number(value) || 0)}\u00b0`, percent: value => `${Math.round(Number(value) || 0)} %` };

/** @param {"speed"|"degrees"|"percent"} kind @param {number|string} value @returns {string} */
export const sliderText = (kind, value) => (SLIDER_TEXTS[kind] ?? String)(value);

/**
 * The SVG path of a wedge that opens upward (the way a guard looks) with the given angle, around the point (0, 0); an empty path for no angle, a circle for 360 degrees or more.
 *
 * @param {number|string} degrees
 * @param {number} radius
 * @returns {string}
 */
export function wedgePath(degrees, radius = 16) {
  const angle = Math.min(360, Math.max(0, Number(degrees) || 0));
  if (angle === 0) return "";
  if (angle === 360) return `M ${-radius} 0 A ${radius} ${radius} 0 1 1 ${radius} 0 A ${radius} ${radius} 0 1 1 ${-radius} 0 Z`;
  const half = (angle / 2) * Math.PI / 180;
  const x = Math.round(radius * Math.sin(half) * 100) / 100;
  const y = Math.round(-radius * Math.cos(half) * 100) / 100;
  return `M 0 0 L ${-x} ${y} A ${radius} ${radius} 0 ${angle > 180 ? 1 : 0} 1 ${x} ${y} Z`;
}

/**
 * The patrol tab: the stored settings with the defaults under them, the awareness levels and the selected level's profile, its reactions with one number field per parameter of the catalogue.
 *
 * @param {object|null|undefined} settings the settings to show: the actor's system.patrol, or the complete settings of a token (the stored ones, the level's stops and gaze are worked out here)
 * @param {string} unitLabel the scene's distance unit
 * @param {string|null} [editLevel] the alert level being edited (it shows that level's cones, stops and gaze); the level the guard is on when missing
 * @returns {object|null} null without patrol data
 */
export function patrolTabContext(settings, unitLabel, editLevel = null) {
  if (!settings) return null;
  // The level being edited is not always the one the guard is on: the GM may work on another level without changing how alert the guard is. The stops and the gaze shown are those of the level being edited.
  const current = AWARENESS_LEVELS.includes(settings.awareness) ? settings.awareness : PATROL_AWARENESS_DEFAULT;
  const selected = AWARENESS_LEVELS.includes(editLevel) ? editLevel : current;
  const patrol = effectiveSettings({ ...settings, awareness: selected });
  const defaults = PATROL_PROFILES[selected];
  const profile = patrol.profiles?.[selected] ?? {};
  return {
    unitLabel,
    awareness: { selected, current, editingOther: selected !== current, levels: AWARENESS_LEVELS.map(id => ({ id, label: `SCARMARK.Patrol.Awareness.${id}`, icon: ALERT_ICONS[id], selected: id === selected, current: id === current })) },
    movement: { ...PATROL_MOVEMENT_DEFAULTS, ...patrol.movement, speed: clampSpeed(patrol.movement?.speed), speedMin: clampSpeed(patrol.movement?.speedMin ?? PATROL_MOVEMENT_DEFAULTS.speedMin), speedMax: clampSpeed(patrol.movement?.speedMax ?? PATROL_MOVEMENT_DEFAULTS.speedMax) },
    speedSlider: SPEED_SLIDER,
    gaze: { ...PATROL_GAZE_DEFAULTS, ...patrol.gaze },
    // The second number of the stop length stays empty while the length is fixed (one number).
    stops: { ...PATROL_STOPS_DEFAULTS, ...patrol.stops, maxSec: patrol.stops?.maxSec === patrol.stops?.minSec ? null : patrol.stops?.maxSec ?? PATROL_STOPS_DEFAULTS.maxSec },
    profile: {
      active: { ...defaults.active, ...profile.active },
      passive: { ...defaults.passive, ...profile.passive },
      stopChance: profile.stopChance ?? defaults.stopChance,
      reactions: {
        active: reactionRows(profile.reactions?.active ?? [], "active", selected),
        passive: reactionRows(profile.reactions?.passive ?? [], "passive", selected)
      }
    }
  };
}

/**
 * The stored reactions of a cone that the catalogue knows for that cone, each with its index in the stored list (the field writes back there) and its parameters (catalogue default under the stored value).
 *
 * @param {Array<{id: string, params?: object}>} reactions
 * @param {"active"|"passive"} cone
 * @param {string} level the alert level the reactions belong to (the field writes back there)
 * @returns {Array<{level: string, cone: string, index: number, id: string, label: string, params: Array<{key: string, label: string, value: number}>}>}
 */
function reactionRows(reactions, cone, level) {
  return reactions.flatMap((reaction, index) => {
    const spec = PATROL_REACTIONS[reaction.id];
    if (!spec?.cones.includes(cone)) return [];
    const params = Object.entries(spec.params).map(([key, initial]) => ({ key, label: `SCARMARK.Patrol.Reaction.${key}`, value: reaction.params?.[key] ?? initial }));
    return [{ level, cone, index, id: reaction.id, label: spec.langKey, params }];
  });
}

/**
 * The rows of the list of guards (sheets/patrol-list.mjs), sorted by name.
 *
 * @param {Array<{id: string, name: string, img?: string, active?: boolean, speed?: number, speedMin?: number, speedMax?: number, path?: object, awareness?: string, speedRandom?: boolean, own?: boolean}>} rows one per token that can patrol
 * @returns {Array<object>} `speed` is the slider's value (PATROL_SPEED_MIN to PATROL_SPEED_MAX); `speedRandom` says the token walks at random speeds (its slider is not used); `mode` is "path" or "random", `canRoute` whether the token has locations to follow; `alert` is the level with its icon and the next one
 */
export function patrolListContext(rows) {
  // The colour of a route is one of its own among the routes of the scene (rules/patrol-path.mjs routeColor).
  const routeIds = rows.filter(row => (row.path?.points?.length ?? 0) > 0).map(row => row.id);
  return [...rows].sort((a, b) => a.name.localeCompare(b.name)).map(row => {
    const level = AWARENESS_LEVELS.includes(row.awareness) ? row.awareness : PATROL_AWARENESS_DEFAULT;
    const next = nextAwareness(level);
    return {
      id: row.id,
      name: row.name,
      img: row.img || "icons/svg/mystery-man.svg",
      active: row.active === true,
      stopped: row.active !== true,
      speed: clampSpeed(row.speed),
      speedText: speedText(row.speed),
      speedRandom: row.speedRandom === true,
      speedMin: clampSpeed(row.speedMin ?? PATROL_MOVEMENT_DEFAULTS.speedMin),
      speedMax: clampSpeed(row.speedMax ?? PATROL_MOVEMENT_DEFAULTS.speedMax),
      own: row.own === true,
      mode: routeMode(row.path),
      routeColor: routeColor(row.id, routeIds, row.path?.color).css,
      canRoute: (row.path?.points?.length ?? 0) > 0,
      alert: { level, icon: ALERT_ICONS[level], label: `SCARMARK.Patrol.Awareness.${level}`, nextLabel: `SCARMARK.Patrol.Awareness.${next}` }
    };
  });
}
