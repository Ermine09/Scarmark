/** Forms: one character with several sheets (a vampire and its human form). Pure data. */

/** What a form can take along from the sheet it comes from. `paths` are the system fields that are copied; `items` the item types that are moved (`natural`: only the natural pieces when true, only the others when false, either when absent); `effects` moves the effects of the actor itself. */
export const FORM_AREAS = {
  attributes: { paths: ["attributes"] },
  skills: { paths: ["skills"] },
  gear: { items: { weapon: false, missile: null, armor: false, gear: null, container: null } },
  natural: { items: { weapon: true, armor: true } },
  wounds: { items: { injury: null } },
  traits: { items: { trait: null } },
  esoterics: { items: { spell: null, invocation: null, psionic: null } },
  effects: { effects: true }
};

/** The areas in the order a dialog lists them. */
export const FORM_AREA_KEYS = Object.keys(FORM_AREAS);

/** Flags of this system (the system id is the scope). On an actor: `forms` is { forms: [{ actorId, carry }], active } on the original and { origin, carry } on a form; `formStash` keeps what a form owned before it borrowed it; `formPending` is { from, to } while a change is under way. On an item or an effect: `formHome` is the id of the actor it belongs to and never leaves. */
export const FORM_FLAGS = { forms: "forms", stash: "formStash", pending: "formPending", home: "formHome" };

/** The actor types that can have forms (a form has the type of its original). */
export const FORM_ACTOR_TYPES = ["character", "npc", "creature", "animal"];

/** The fields of the prototype token of a form that a placed token takes over when the character changes into it (not its disposition, vision or position: those belong to the scene). */
export const FORM_TOKEN_FIELDS = ["name", "texture", "width", "height", "ring", "light", "alpha", "lockRotation"];

/** Pictures that mean nobody chose one (Foundry's default for a new actor). */
export const FORM_DEFAULT_PICTURES = ["icons/svg/mystery-man.svg"];

/** The world folder of actors the sheets of the forms are kept in (a top folder, made when it is missing). The forms of an existing sheet are looked for in it only. */
export const FORM_FOLDER = "01 Podoby";
