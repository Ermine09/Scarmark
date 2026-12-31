/**
 * The view model of the sheet of a saved region (sheets/item-region-sheet.mjs, templates/item/region/body.hbs): its shapes in words, and each behavior with the roll-downs of its fields. Pure: the text comes through `localize` and `format`.
 */
import { REGION_BEHAVIOR_STEP, REGION_WHEN, REGION_WHO, REGION_FREQUENCY } from "../config/index.mjs";
import { optionsOf } from "./format.mjs";

const squaresOf = (pixels, size) => Math.round((pixels / size) * 10) / 10;

/** One shape in words: "circle, 2 squares across", "rectangle, 3 x 2 squares", "(a hole)" after a hole. Without the grid size the size is left out. `t(key, data)` looks up SCARMARK.RegionSheet.<key>. */
export function shapeText(shape, gridSize, t) {
  const size = Number(gridSize) > 0 ? Number(gridSize) : null;
  let text;
  switch (shape?.type) {
    case "circle":
      text = size ? t("shapeCircle", { n: squaresOf(shape.radius * 2, size) }) : t("shapeCircleBare");
      break;
    case "rectangle":
      text = size ? t("shapeRectangle", { w: squaresOf(shape.width, size), h: squaresOf(shape.height, size) }) : t("shapeRectangleBare");
      break;
    case "ellipse":
      text = t("shapeEllipse");
      break;
    case "polygon":
      text = t("shapePolygon");
      break;
    default:
      text = t("shapeOther");
  }
  return shape?.hole ? `${text} ${t("hole")}` : text;
}

/**
 * @param {{system: {color: string, gridSize: number, shapes: object[], behaviors: object[]}}} item the saved region
 * @param {{localize: (key: string) => string, format: (key: string, data?: object) => string, panelOf: (index: number) => object}} o `panelOf` is the Actions panel of the behavior at that index (sheets/actions/action-panel.mjs prepareActionsPanel)
 */
export function buildRegionSheet(item, { localize, format, panelOf }) {
  const { color, gridSize, shapes = [], behaviors = [] } = item.system;
  const t = (key, data) => format(`SCARMARK.RegionSheet.${key}`, data);
  return {
    color,
    shapes: shapes.map(shape => shapeText(shape, gridSize, t)),
    behaviors: behaviors.map((behavior, index) => {
      const mine = behavior.type === REGION_BEHAVIOR_STEP;
      return {
        index,
        prefix: `system.behaviors.${index}`,
        mine,
        name: behavior.name,
        disabled: behavior.disabled === true,
        otherText: mine ? "" : t("otherBehavior", { type: behavior.type }),
        pause: behavior.pause === true,
        whenOptions: mine ? optionsOf(REGION_WHEN, behavior.when, localize) : [],
        whenHint: mine && REGION_WHEN[behavior.when] ? localize(REGION_WHEN[behavior.when].hint) : "",
        whoOptions: mine ? optionsOf(REGION_WHO, behavior.who, localize) : [],
        frequencyOptions: mine ? optionsOf(REGION_FREQUENCY, behavior.frequency, localize) : [],
        panel: mine ? panelOf(index) : null
      };
    })
  };
}
