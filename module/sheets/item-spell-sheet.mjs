/** Spell sheet: a single Properties panel (mirrors Invocation). No actor sheet lists or casts spells since 1.2.1 (free magic, Arcane 2.0). */
import ScarmarkEsotericSheet from "./item-esoteric-sheet.mjs";
import { bodyParts } from "./item-layout.mjs";

/** Magic Type is chosen from the owning actor's Arcane Esoterics skills. */
export default class ScarmarkSpellSheet extends ScarmarkEsotericSheet {

  static DEFAULT_OPTIONS = {
    classes: ["spell"]
  };

  static PARTS = bodyParts("spell/body", ["esoteric-body", "esoteric-header", "notes-field", "description-field", "key-field", "portrait", "name-input"]);

  /** @override */
  get skillKind() {
    return "arcane";
  }
}
