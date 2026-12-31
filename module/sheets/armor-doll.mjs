/**
 * The figure of the Armor tab (templates/actor/partials/armor-figure.hbs): the mannequin with each hit location tinted as deep as the layers that still protect it, or, with a damage aspect picked in the buttons under it, its protection against that aspect (view/armor-view.mjs partShade; the pick stays while the sheet is open), a line from each box to its part, and the box, its line and its part marked together when either is pointed at (Mannequin `linked`). The boxes carry what it needs (data-slot, data-shade; view/armor-view.mjs armorDoll). The figure is as tall as the columns of boxes (as wide as that makes it), and the lines are measured from where the boxes and the figure really are, so a box may be as high as its layers need.
 */
import { DAMAGE_ASPECTS, MANNEQUIN_SIZE } from "../config/index.mjs";
import { partShade } from "../view/armor-view.mjs";
import { esc } from "../helpers/escape.mjs";
import { Mannequin, nextFrame } from "./mannequin.mjs";
import { removeLocation, locationOfSlot } from "./armor-locations.mjs";

/** How far below the top of a box its line starts: the middle of its name row. */
const LINE_FROM_TOP = 11;

/** The tint of every part of the figure, from the data of its box: as deep as the layers that protect it, or, with a damage aspect picked, its protection against that aspect. */
function makeTints(boxes, aspect) {
  return Object.fromEntries(Array.from(boxes, ([slot, box]) => {
    const protection = Object.fromEntries(Object.keys(DAMAGE_ASPECTS).map(key => [key, Number(box.dataset[key])]));
    return [slot, { color: "--sm-mannequin-tint", alpha: partShade({ layers: Number(box.dataset.shade) || 0, protection }, aspect) }];
  }));
}

/** The figure is as tall as the columns: its width follows from their height (the figure's area takes no part in the row heights, css contain: size). Rounded down, so it never makes them taller. */
function fitFigure(doll) {
  const height = doll.querySelector(".armor-column")?.offsetHeight ?? 0;
  if (!height) return;
  const width = `${Math.floor(height * MANNEQUIN_SIZE.width / MANNEQUIN_SIZE.height)}px`;
  if (doll.style.getPropertyValue("--armor-figure-width") !== width) doll.style.setProperty("--armor-figure-width", width);
}

/** The line from a box to its part of the figure (SVG markup): from the side of the box that faces the figure, at the middle of its name row, to the anchor of the part. Empty when the part or the box is not there. */
function lineMarkup(slot, box, end, area, figure) {
  const rect = box.getBoundingClientRect();
  if (!end || !rect.width) return "";
  const x1 = (rect.right <= figure.left + figure.width / 2 ? rect.right : rect.left) - area.left;
  const y1 = rect.top + LINE_FROM_TOP - area.top;
  const [x2, y2] = [end.x - area.left, end.y - area.top];
  return `<g class="doll-line" data-slot="${esc(slot)}"><path d="M${x1} ${y1} L${x2} ${y2}"/><circle cx="${x2}" cy="${y2}" r="2.5"/></g>`;
}

/**
 * Draw the lines again, only when a box or the figure has moved since `previous`.
 *
 * @param {{doll: Element, canvas: Element, lines: SVGElement, boxes: Map<string, Element>, mannequin: Mannequin}} parts
 * @param {string} previous the layout key of the last drawing
 * @returns {string} the layout key of what is drawn now
 */
function drawLines({ doll, canvas, lines, boxes, mannequin }, previous) {
  fitFigure(doll);
  const area = doll.getBoundingClientRect();
  const figure = canvas.getBoundingClientRect();
  const layout = [area.width, area.height, figure.left - area.left, figure.top - area.top, figure.width, ...Array.from(boxes.values(), box => box.offsetTop)].join(",");
  if (layout === previous) return previous;
  Object.entries({ viewBox: `0 0 ${area.width} ${area.height}`, width: area.width, height: area.height }).forEach(([name, value]) => lines.setAttribute(name, value));
  lines.innerHTML = Array.from(boxes, ([slot, box]) => lineMarkup(slot, box, mannequin.anchor(slot), area, figure)).join("");
  return layout;
}

/** Draw the figure of the sheet's Armor tab again (the HTML of the tab is new after every render) and forget the old one. */
export function wireArmorDoll(sheet) {
  sheet._armorDoll?.destroy();
  sheet._armorDoll = null;
  const doll = sheet.element.querySelector(".armor-doll");
  const canvas = doll?.querySelector("canvas.armor-mannequin");
  const lines = doll?.querySelector("svg.armor-lines");
  if (!canvas || !lines) return;

  const boxes = new Map(Array.from(doll.querySelectorAll(".armor-box[data-slot]"), box => [box.dataset.slot, box]));
  // Every location the actor has, with or without armor: a part of the figure whose location is not in it is dark.
  const names = new Map(Array.from(doll.querySelectorAll(".armor-slots [data-slot]"), item => [item.dataset.slot, item.textContent.trim()]));
  let fit = sheet.element.classList.contains("sm-fit-armor");
  const buttons = Array.from(doll.querySelectorAll("[data-armor-aspect]"));
  let aspect = Object.hasOwn(DAMAGE_ASPECTS, sheet._armorAspect) ? sheet._armorAspect : "";

  // The box of the tapped part is shown (see onPick).
  const pick = () => {
    for (const [slot, box] of boxes) box.classList.toggle("is-picked", slot === sheet._armorPick);
  };
  // When the boxes do not fit (sheets/adaptive-view.mjs) the figure stands alone and the table of the tapped location is shown under it (the same part again hides it).
  const onPick = (slot) => {
    sheet._armorPick = sheet._armorPick === slot ? "" : slot;
    pick();
  };
  // A click on a part: while the GM deletes locations it picks the location, on a narrow sheet it shows the table of the part.
  const onClick = (slot) => {
    if (sheet._removingLocation) void removeLocation(sheet, locationOfSlot(sheet, slot));
    else onPick(slot);
  };
  const mannequin = new Mannequin(canvas, {
    tints: makeTints(boxes, aspect),
    present: new Set(names.keys()),
    // With an aspect picked, the name under the pointer has the protection against it (a location without armor has no numbers).
    label: (slot) => {
      const box = boxes.get(slot);
      const name = box?.querySelector(".armor-box-name")?.textContent.trim() ?? names.get(slot) ?? "";
      return aspect && box ? `${name}: ${box.dataset[aspect]}` : name;
    },
    linked: doll,
    onPick: null
  });
  const sync = () => { mannequin.onPick = fit || sheet._removingLocation ? onClick : null; };
  sync();
  pick();
  const show = () => {
    doll.dataset.aspect = aspect;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.armorAspect === aspect));
  };
  show();
  const onAspect = (event) => {
    const button = event.target.closest("[data-armor-aspect]");
    if (!button) return;
    aspect = sheet._armorAspect = button.dataset.armorAspect;
    show();
    mannequin.setTints(makeTints(boxes, aspect));
  };
  doll.addEventListener("click", onAspect);
  fitFigure(doll);

  let drawn = "";
  const redraw = nextFrame(() => { drawn = drawLines({ doll, canvas, lines, boxes, mannequin }, drawn); });
  const observer = new ResizeObserver(redraw);
  observer.observe(doll);
  mannequin.ready.then(() => { drawn = ""; redraw(); });

  sheet._armorDoll = {
    setPick(on) {
      fit = on;
      sync();
    },
    sync,
    destroy() {
      observer.disconnect();
      redraw.cancel();
      doll.removeEventListener("click", onAspect);
      mannequin.destroy();
    }
  };
}
