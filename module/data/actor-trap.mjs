/**
 * Data model of the "trap" actor: the trap fields of a gear item (data/shared-fields.mjs trapFields), who knows it, and the item it was made from.
 */
import { trapFields, htmlField } from "./shared-fields.mjs";
import { migrateTrapSettings } from "../rules/index.mjs";

const fields = foundry.data.fields;

export default class ScarmarkTrapActorData extends foundry.abstract.TypeDataModel {

  /** @override Settings of an older shape become the current ones. */
  static migrateData(source) {
    migrateTrapSettings(source);
    return super.migrateData(source);
  }

  static defineSchema() {
    return {
      ...trapFields(),
      description: htmlField(),
      // Who knows the trap, so it does not go off for them: actor uuids and user entries (helpers/trap-knowledge.mjs).
      knownBy: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] }),
      // The gear item it was made from, as data (no id); empty for a trap made in the Actors sidebar.
      source: new fields.ObjectField()
    };
  }
}
