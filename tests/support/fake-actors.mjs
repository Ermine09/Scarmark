/** Small in-memory actors and items for the tests of the helpers that move coins and goods (shopTrade, settleFor): an actor holds items in a Map, `failCreate` makes creating items fail. Pure data, no Foundry globals needed (the test sets fromUuid and the stub does the rest). */

export class Items extends Map {
  get contents() { return [...this.values()]; }
  filter(fn) { return this.contents.filter(fn); }
  find(fn) { return this.contents.find(fn); }
  map(fn) { return this.contents.map(fn); }
}

let counter = 0;
export class FakeItem {
  constructor(data, parent) { this.data = structuredClone(data); this.parent = parent; }
  get id() { return this.data._id; }
  get type() { return this.data.type; }
  get name() { return this.data.name; }
  get img() { return ""; }
  get system() { return this.data.system; }
  getFlag() { return undefined; }
  toObject() { return structuredClone(this.data); }
  async update(changes) {
    for (const [path, value] of Object.entries(changes)) {
      const keys = path.split(".");
      const last = keys.pop();
      keys.reduce((o, k) => o[k], this.data)[last] = value;
    }
  }
  async delete() { this.parent.items.delete(this.id); }
}

/** An actor with items; `shop` data makes it a shop. `failCreate` makes creating items fail. */
export function actor(uuid, type, items, shop = null) {
  const doc = {
    documentName: "Actor", uuid, id: uuid, name: uuid, type, isOwner: true, failCreate: false,
    items: new Items(),
    testUserPermission: () => true,
    system: shop ? { toObject: () => structuredClone(shop) } : {},
    async createEmbeddedDocuments(_kind, datas) {
      if (doc.failCreate) throw new Error("create failed");
      const made = datas.map(data => new FakeItem({ ...data, _id: data._id ?? `new${++counter}` }, doc));
      made.forEach(item => doc.items.set(item.id, item));
      return made;
    },
    async deleteEmbeddedDocuments(_kind, ids) {
      ids.forEach(id => doc.items.delete(id));
    },
    async update() {}
  };
  items.forEach(data => doc.items.set(data._id, new FakeItem(data, doc)));
  return doc;
}

export const good = (id, name, quantity, value, extra = {}) => ({ _id: id, type: "gear", name, system: { quantity, value, container: "", tags: [], ...extra } });
export const coins = (id, quantity) => good(id, "Pfennig", quantity, 1, { tags: ["coin"] });

/** Give a fake document (a user) flags that keep what is set: getFlag, setFlag (async, as in Foundry) and the stored values in `storedFlags`. */
export function withFlags(doc) {
  const storedFlags = new Map();
  return Object.assign(doc, {
    storedFlags,
    getFlag: (scope, key) => storedFlags.get(`${scope}.${key}`),
    setFlag: async (scope, key, value) => { storedFlags.set(`${scope}.${key}`, value); return doc; }
  });
}
