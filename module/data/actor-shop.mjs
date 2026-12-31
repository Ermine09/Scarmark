/**
 * Data model of the "shop" ACTOR type: a shopkeeper's stall. The goods are real items on the actor (the Goods tab, the gear part of the container sheet); this model holds what the shop does with them: what it offers (`sells`), what it takes (`buys`), its percentages, the shopkeeper and the services. The rules that read it are rules/shop.mjs; the trades are made by helpers/shop-gm.mjs.
 */
import ScarmarkContainerActorData from "./actor-container.mjs";

const fields = foundry.data.fields;

/** A percentage the shop may or may not have ("" in the form: none). */
const percent = () => new fields.NumberField({ required: false, nullable: true, initial: null, min: 0 });

/** A list of words (names, tags, item types). */
const words = () => new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: [] });

/** A rule of the shop: what an item must be to be offered or taken (rules/shop.mjs ruleMatches). */
const ruleField = (extra = {}) => new fields.SchemaField({
  names: words(),
  tags: words(),
  types: words(),
  minPrice: new fields.NumberField({ required: false, nullable: true, initial: null, min: 0 }),
  maxPrice: new fields.NumberField({ required: false, nullable: true, initial: null, min: 0 }),
  ...extra
});

/** Extends the container actor model (its goods are items on the actor, as in a chest: Max Capacity, the actions and the gear summary come with it). */
export default class ScarmarkShopActorData extends ScarmarkContainerActorData {

  static defineSchema() {
    return {
      ...super.defineSchema(),
      // The older "closed" tick: no longer read (a shop is open by its hours, below); kept as it is stored.
      closed: new fields.BooleanField({ required: true, initial: false }),
      // The hours the shop is open, in world time ("HH:MM"; empty: always open). Outside them it shows its goods to nobody.
      hours: new fields.SchemaField({
        from: new fields.StringField({ required: true, initial: "" }),
        to: new fields.StringField({ required: true, initial: "" })
      }),
      // Barter: customers may offer items for items (the Barter tab of the shop window); the GM decides on every proposal.
      barter: new fields.BooleanField({ required: true, initial: false }),
      // What the shop asks and pays, in percent of the value of an item (the percentages of an item type and of a character multiply with these).
      sellPercent: new fields.NumberField({ required: true, initial: 100, min: 0 }),
      buyPercent: new fields.NumberField({ required: true, initial: 50, min: 0 }),
      typePercents: new fields.ArrayField(new fields.SchemaField({
        type: new fields.StringField({ required: true, blank: false }),
        sell: percent(),
        buy: percent()
      }), { required: true, initial: [] }),
      // By species of the customer (the race of a character, the species of a creature); the percentages of single characters below are the older way and stay as they are stored.
      speciesPercents: new fields.ArrayField(new fields.SchemaField({
        species: new fields.StringField({ required: true, initial: "" }),
        sell: percent(),
        buy: percent()
      }), { required: true, initial: [] }),
      characterPercents: new fields.ArrayField(new fields.SchemaField({
        uuid: new fields.StringField({ required: true, blank: false }),
        name: new fields.StringField({ required: true, initial: "" }),
        sell: percent(),
        buy: percent()
      }), { required: true, initial: [] }),
      // "Prodává": which of its items the shop offers (no part: all of them).
      sells: ruleField(),
      // "Vykupuje": what the shop takes from a customer; it takes nothing without a rule, unless `all` is ticked.
      buys: ruleField({ all: new fields.BooleanField({ required: true, initial: false }) }),
      // The shopkeeper: how easily they give way to a bargain (0 to 100; it is told to the GM, the GM decides), the greeting shown under the name of the shop and a description of the shopkeeper.
      keeper: new fields.SchemaField({
        haggle: new fields.NumberField({ required: true, integer: true, initial: 50, min: 0, max: 100 }),
        greeting: new fields.StringField({ required: true, initial: "" }),
        description: new fields.StringField({ required: true, initial: "" })
      }),
      // Services (a mercenary, a night's bed): bought for coins, nothing goes into the inventory. quantity -1: no end.
      services: new fields.ArrayField(new fields.SchemaField({
        name: new fields.StringField({ required: true, initial: "" }),
        description: new fields.StringField({ required: true, initial: "" }),
        price: new fields.NumberField({ required: true, initial: 0, min: 0 }),
        quantity: new fields.NumberField({ required: true, integer: true, initial: -1, min: -1 })
      }), { required: true, initial: [] })
    };
  }
}
