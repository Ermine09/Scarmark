/**
 * Data model of the "region" item type: a saved region, an entry of the regions compendium. It keeps a Foundry region whole: its shapes (as they are, in pixels, with the size of a grid square they were drawn on), its colour, and its behaviors. A behavior of the system (the "step" behavior: a token steps in, stops, passes through ...) is real fields and a list of actions, edited on the sheet with the Actions panel; a behavior of any other type keeps its settings as they were (`other`). A region is made from it centered on a point (rules/regions.mjs regionDataAt, helpers/regions.mjs).
 */
import { REGION_BEHAVIOR_STEP, TRAP_REGION_COLOR } from "../config/index.mjs";
import { actionsField, htmlField, regionTriggerFields } from "./shared-fields.mjs";

const fields = foundry.data.fields;

export default class ScarmarkRegionData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    return {
      description: htmlField(),
      color: new fields.StringField({ required: true, initial: TRAP_REGION_COLOR, blank: true }),
      // How many pixels a grid square was across when the region was drawn: tells the size of the shapes in squares.
      gridSize: new fields.NumberField({ required: true, initial: 100, min: 1 }),
      // The shapes of the region as Foundry stores them (rectangle, circle, ellipse, polygon ...), around the point where it was drawn; placing it moves them all together.
      shapes: new fields.ArrayField(new fields.ObjectField(), { required: true, initial: () => [] }),
      behaviors: new fields.ArrayField(new fields.SchemaField({
        type: new fields.StringField({ required: true, initial: REGION_BEHAVIOR_STEP }),
        name: new fields.StringField({ required: true, initial: "", blank: true }),
        disabled: new fields.BooleanField({ required: true, initial: false }),
        ...regionTriggerFields(),
        actions: actionsField(),
        // The settings of a behavior that is not of the system, as they were.
        other: new fields.ObjectField()
      }), { required: true, initial: () => [] }),
      // What else a region has (who sees it, its elevation), as Foundry stores it.
      extra: new fields.ObjectField()
    };
  }
}
