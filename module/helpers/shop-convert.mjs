/**
 * Shops from the Item Piles merchants of a compendium: `game.scarmark.convertMerchants()` (a GM runs it from a macro). Every actor of the chosen Actor compendium that Item Piles marks as a merchant becomes a shop actor in the folder "Obchody": its name, picture and token, its goods with their marks, its percentages and its services (rules/shop-convert.mjs). The goods that lie in a container of the merchant are copied as loose goods. A shop of the same name that is already there gets the goods it does not hold yet (by name) and is otherwise left alone, so the macro can be run again to fill a shop. Nothing of the compendium changes. The flags of Item Piles are read as plain data, so the module does not have to be on.
 */
import { COIN_PACK } from "../config/index.mjs";
import { SYSTEM_ID } from "../constants.mjs";
import { shopFromPile, missingGoods } from "../rules/index.mjs";
import { esc } from "./escape.mjs";
import { ensureFolder } from "./folders.mjs";
import { warn } from "./notify.mjs";
import { fieldValue } from "./form-fields.mjs";
import { localizer } from "./i18n.mjs";
import { askYesNo } from "./confirm.mjs";

const { DialogV2 } = foundry.applications.api;
const FOLDER = "Obchody";

const T = localizer("SCARMARK.Shop.convert");

/** The flag data of Item Piles on a document, read as plain data. */
const pilesData = (document, key) => foundry.utils.deepClone(document.flags?.["item-piles"]?.[key] ?? null);

/** The world folder the shops go into (made when missing). */
const targetFolder = () => ensureFolder("Actor", FOLDER);

/** Ask where the merchants are: a world folder of actors or an Actor compendium (the one that looks like the merchants first). */
async function askSource() {
  const sources = [
    ...game.folders.filter(folder => folder.type === "Actor").map(folder => ({ key: `folder:${folder.id}`, title: folder.name, load: async () => folder.contents })),
    ...game.packs.filter(pack => pack.documentName === "Actor").map(pack => ({ key: `pack:${pack.collection}`, title: `${pack.title} (${pack.collection})`, load: () => pack.getDocuments() }))
  ];
  if (!sources.length) return null;
  const guess = sources.find(source => /kupc|merchant/i.test(source.title)) ?? sources[0];
  const options = sources.map(source => `<option value="${esc(source.key)}" ${source === guess ? "selected" : ""}>${esc(source.title)}</option>`).join("");
  const key = await DialogV2.prompt({
    window: { title: T("title") },
    content: `<p>${esc(T("choose"))}</p><select name="source">${options}</select>`,
    ok: { label: T("go"), callback: (event, button) => fieldValue(button.form, "source", "") },
    rejectClose: false
  });
  return sources.find(source => source.key === key) ?? null;
}

/** The data of one shop actor and what to tell about it. */
function shopData(actor, pile, folder) {
  const items = actor.items.map(item => ({ id: item.id, name: item.name, type: item.type, quantity: Number(item.system.quantity) || 0, value: Number(item.system.value) || 0, tags: item.system.tags ?? [], itemPiles: pilesData(item, "item") }));
  const result = shopFromPile(pile ?? {}, items);
  const coinSource = `Compendium.${COIN_PACK}.`;
  const goodItems = actor.items.filter(item => result.goods.includes(item.id) && !String(item._stats?.compendiumSource ?? "").startsWith(coinSource)).map(item => {
    const data = item.toObject();
    delete data._id;
    data.system.container = "";
    data.system.carried = true;
    delete data.flags?.["item-piles"];
    data.flags = { ...(data.flags ?? {}), [SYSTEM_ID]: { ...(data.flags?.[SYSTEM_ID] ?? {}), shop: result.marks[item.id] ?? {} } };
    return data;
  });
  if (!goodItems.length && actor.items.size) result.notes.push({ key: "noGoods", count: actor.items.size });
  const source = actor.prototypeToken?.toObject?.() ?? {};
  return {
    data: {
      name: actor.name,
      type: "shop",
      img: actor.img,
      folder: folder.id,
      system: { ...result.system, keeper: { haggle: 50, greeting: "" } },
      prototypeToken: { name: source.name ?? actor.name, texture: source.texture, width: source.width, height: source.height, actorLink: true },
      items: goodItems
    },
    notes: result.notes,
    goods: goodItems.length,
    services: result.system.services.length,
    breakdown: breakdownOf(actor, goodItems.length, result.system.services.length)
  };
}

/** A line that tells what the merchant holds by type, to see why items did not become goods. */
function breakdownOf(actor, goods, services) {
  const types = {};
  for (const item of actor.items) types[item.type] = (types[item.type] ?? 0) + 1;
  return T("breakdown", { total: actor.items.size, types: Object.entries(types).map(([type, count]) => `${type} ${count}`).join(", ") || "-", goods, services });
}

/** Show what was made and what was left out. */
function report(made, filled, skipped, packTitle) {
  const added = filled.map(entry => `<li><strong>${esc(entry.name)}</strong>: ${esc(T("added", { count: entry.added }))} <small>${esc(entry.breakdown)}</small></li>`).join("");
  const rows = made.map(entry => `<li><strong>${esc(entry.name)}</strong>: ${esc(T("counts", { goods: entry.goods, services: entry.services }))} <small>${esc(entry.breakdown)}</small>${entry.notes.length ? `<ul>${entry.notes.map(note => `<li>${esc(game.i18n.format(`SCARMARK.Shop.convert.note.${note.key}`, note))}</li>`).join("")}</ul>` : ""}</li>`).join("");
  const left = skipped.map(entry => `<li>${esc(entry.name)}: ${esc(entry.reason)}${entry.breakdown ? ` <small>${esc(entry.breakdown)}</small>` : ""}</li>`).join("");
  return DialogV2.prompt({
    window: { title: T("doneTitle") },
    content: `<p>${esc(T("done", { count: made.length, pack: packTitle }))}</p><ul>${rows}</ul>${added ? `<p>${esc(T("filled", { count: filled.length }))}</p><ul>${added}</ul>` : ""}${left ? `<p>${esc(T("skipped"))}</p><ul>${left}</ul>` : ""}`,
    ok: { label: T("ok") },
    rejectClose: false
  });
}

/** Make shops of the Item Piles merchants of a compendium (the GM's macro). */
export async function convertMerchants() {
  if (!game.user.isGM) return warn("SCARMARK.Shop.convert.gmOnly");
  const pack = await askSource();
  if (!pack) return undefined;
  const documents = await pack.load();
  const merchants = documents.filter(actor => pilesData(actor, "data")?.type === "merchant");
  let chosen = merchants;
  if (!merchants.length) {
    const all = await askYesNo({ title: T("title"), text: T("noFlags", { count: documents.length, pack: pack.title }) });
    if (!all) return undefined;
    chosen = documents;
  }
  const folder = await targetFolder();
  const made = [];
  const filled = [];
  const skipped = documents.filter(actor => !chosen.includes(actor)).map(actor => ({ name: actor.name, reason: T("notMerchant") }));
  for (const actor of chosen) {
    const { data, notes, goods, services, breakdown } = shopData(actor, pilesData(actor, "data"), folder);
    const shop = game.actors.find(entry => entry.type === "shop" && entry.name === actor.name && entry.folder?.id === folder.id);
    if (shop) {
      const toAdd = missingGoods(shop.items.map(item => item.name), data.items);
      if (!toAdd.length) {
        skipped.push({ name: actor.name, reason: T("upToDate", { count: shop.items.size }), breakdown });
        continue;
      }
      await shop.createEmbeddedDocuments("Item", toAdd);
      filled.push({ name: actor.name, added: toAdd.length, breakdown });
      continue;
    }
    await Actor.create(data);
    made.push({ name: actor.name, notes, goods, services, breakdown });
  }
  return report(made, filled, skipped, pack.title);
}
