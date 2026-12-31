/**
 * The wooden mannequin, drawn on a canvas: the figure, a tint on each part, the parts the wearer lacks darkened, and the part under the pointer marked and named, together with the boxes, rows or lines of the sheet that stand for it. The Armor tab (sheets/armor-doll.mjs) and the coverage of an armor piece (item-armor-sheet.mjs) use it. The pictures load once per client and the hit map is made once from them (view/mannequin.mjs), so a sheet that renders again draws at once.
 *
 * The colors come from the CSS of the canvas: each part's tint names its custom property (--sm-mannequin-tint), --sm-mannequin-pointed is the part under the pointer and --sm-mannequin-absent a part the wearer lacks.
 */
import { MANNEQUIN_PATH, MANNEQUIN_SIZE, MANNEQUIN_SLOTS, MANNEQUIN_ALPHA_MIN, MANNEQUIN_POINTED } from "../config/index.mjs";
import { mannequinMap } from "../view/mannequin.mjs";

const { width: WIDTH, height: HEIGHT } = MANNEQUIN_SIZE;

let loading = null;
let loaded = null;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Scarmark | the mannequin picture ${file} did not load`));
    image.src = `${MANNEQUIN_PATH}${file}`;
  });
}

/** The figure, every part (its picture, its box and middle, its tinted copies by color) and the hit map. A failed load is tried again by the next sheet. */
function loadArtwork() {
  loading ??= (async () => {
    const [figure, ...pictures] = await Promise.all([loadImage("mannequin.png"), ...MANNEQUIN_SLOTS.map(slot => loadImage(`${slot}.png`))]);
    const scratch = document.createElement("canvas");
    scratch.width = WIDTH;
    scratch.height = HEIGHT;
    const context = scratch.getContext("2d", { willReadFrequently: true });
    const { map, parts } = mannequinMap(pictures.length, (index) => {
      context.clearRect(0, 0, WIDTH, HEIGHT);
      context.drawImage(pictures[index], 0, 0);
      return context.getImageData(0, 0, WIDTH, HEIGHT).data;
    }, WIDTH, HEIGHT, MANNEQUIN_ALPHA_MIN);
    loaded = {
      figure,
      map,
      parts: new Map(MANNEQUIN_SLOTS.map((slot, index) => [slot, { picture: pictures[index], box: parts[index], tints: new Map() }]))
    };
    return loaded;
  })().catch(error => {
    loading = null;
    throw error;
  });
  return loading;
}

/** The part's picture filled with one color, cut to its box; made once per color. */
function tinted(part, color) {
  let canvas = part.tints.get(color);
  if (!canvas) {
    const { x, y, w, h } = part.box;
    canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d");
    context.drawImage(part.picture, x, y, w, h, 0, 0, w, h);
    context.globalCompositeOperation = "source-in";
    context.fillStyle = color;
    context.fillRect(0, 0, w, h);
    part.tints.set(color, canvas);
  }
  return canvas;
}

/** `fn` run once in the next frame however often it is asked for before then; `cancel` drops a pending run. Drawing from a ResizeObserver this way never changes the layout it is told about (no "ResizeObserver loop" error). */
export function nextFrame(fn) {
  let frame = null;
  const run = () => { frame ??= requestAnimationFrame(() => { frame = null; fn(); }); };
  run.cancel = () => { if (frame) cancelAnimationFrame(frame); frame = null; };
  return run;
}

export class Mannequin {
  /**
   * @param {HTMLCanvasElement} canvas its parent holds the name shown under the pointer, so it must be positioned (CSS position: relative)
   * @param {object} options
   * @param {Object<string, {color: string, alpha: number}>} options.tints the tint of each slot: the CSS custom property of its color and how strongly, 0 to 1 (a slot left out is not tinted)
   * @param {Set<string>} options.present the slots the wearer has; the others are darkened and cannot be pointed at (unless `darkenAbsent` is false: the Armor tab shows no overlay on a part without armor)
   * @param {(slot: string) => string} options.label the name of a slot shown under the pointer
   * @param {HTMLElement} options.linked the elements in it with a data-slot (the boxes of the Armor tab, the rows of the armor sheet, the lines) are marked (class is-marked) with their part, and pointing at one of them marks its part
   * @param {((slot: string) => void)|null} [options.onPick] a click on a part; without it the parts cannot be clicked
   */
  constructor(canvas, { tints, present, label, linked, onPick = null, darkenAbsent = true }) {
    Object.assign(this, { canvas, tints, present, label, linked, onPick, darkenAbsent, pointed: null });
    this.tip = Object.assign(document.createElement("div"), { className: "sm-mannequin-tip", hidden: true });
    canvas.after(this.tip);
    const slotOf = (event) => (event.target === canvas ? undefined : event.target.closest?.("[data-slot]")?.dataset.slot ?? null);
    this.listeners = [
      [canvas, "pointermove", (event) => this.#point(this.#slotAt(event), event)],
      [canvas, "pointerleave", () => this.#point(null)],
      [canvas, "click", (event) => { const slot = this.#slotAt(event); if (slot) this.onPick?.(slot); }],
      // Pointing at a linked element (the canvas has its own listeners above).
      [linked, "pointerover", (event) => { const slot = slotOf(event); if (slot !== undefined) this.highlight(slot); }],
      [linked, "pointerleave", () => this.highlight(null)]
    ];
    for (const [target, name, listener] of this.listeners) target.addEventListener(name, listener);
    // A tab that was hidden has no size: draw again when it gets one, or when the window is resized.
    this.drawSoon = nextFrame(() => this.draw());
    this.observer = new ResizeObserver(this.drawSoon);
    this.observer.observe(canvas);
    if (loaded) this.draw();
    this.ready = loadArtwork().then(() => {
      this.draw();
      return this;
    }, error => {
      console.warn(error);
      canvas.classList.add("sm-mannequin-failed");
      return this;
    });
  }

  /** Tint the parts anew (as options.tints) and draw. */
  setTints(tints) {
    this.tints = tints;
    this.draw();
  }

  /** Mark a part and its linked elements, or none. */
  highlight(slot) {
    if (slot === this.pointed) return;
    this.pointed = slot;
    for (const element of this.linked.querySelectorAll("[data-slot]")) element.classList.toggle("is-marked", element.dataset.slot === slot);
    this.draw();
  }

  /** The middle of a part in pixels of the page, or null (no such part, or not drawn yet). */
  anchor(slot) {
    const box = loaded?.parts.get(slot)?.box;
    const rect = this.canvas.getBoundingClientRect();
    if (!box || !rect.width) return null;
    return { x: rect.left + box.cx / WIDTH * rect.width, y: rect.top + box.cy / HEIGHT * rect.height };
  }

  draw() {
    const width = this.canvas.clientWidth;
    if (!loaded || !width || this.destroyed) return;
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(width * HEIGHT / WIDTH * ratio);
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) Object.assign(this.canvas, { width: pixelWidth, height: pixelHeight });
    const context = this.canvas.getContext("2d");
    context.setTransform(pixelWidth / WIDTH, 0, 0, pixelHeight / HEIGHT, 0, 0);
    context.imageSmoothingQuality = "high";
    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.drawImage(loaded.figure, 0, 0, WIDTH, HEIGHT);
    const style = getComputedStyle(this.canvas);
    const paint = (slot, colorName, alpha) => {
      const part = loaded.parts.get(slot);
      const fill = style.getPropertyValue(colorName).trim();
      if (!part?.box || !fill || !alpha) return;
      context.globalAlpha = alpha;
      context.drawImage(tinted(part, fill), part.box.x, part.box.y);
    };
    for (const slot of loaded.parts.keys()) {
      const tint = this.tints[slot];
      if (!this.present.has(slot)) {
        if (this.darkenAbsent) paint(slot, "--sm-mannequin-absent", 1);
      }
      else if (tint) paint(slot, tint.color, tint.alpha);
    }
    if (this.pointed) paint(this.pointed, "--sm-mannequin-pointed", MANNEQUIN_POINTED);
    context.globalAlpha = 1;
  }

  destroy() {
    this.destroyed = true;
    this.observer.disconnect();
    this.drawSoon.cancel();
    for (const [target, name, listener] of this.listeners) target.removeEventListener(name, listener);
    this.tip.remove();
  }

  /** The slot under the pointer that the wearer has, or null. */
  #slotAt(event) {
    if (!loaded) return null;
    const rect = this.canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / rect.width * WIDTH);
    const y = Math.floor((event.clientY - rect.top) / rect.height * HEIGHT);
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return null;
    const slot = MANNEQUIN_SLOTS[loaded.map[y * WIDTH + x] - 1];
    return slot && this.present.has(slot) ? slot : null;
  }

  /** The pointer on the canvas: the name above it, the hand cursor where a click picks, the part marked. */
  #point(slot, event) {
    this.canvas.classList.toggle("sm-mannequin-pick", !!(slot && this.onPick));
    this.tip.hidden = !(slot && event);
    if (!this.tip.hidden) {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.tip.textContent = this.label(slot);
      this.tip.style.left = `${event.clientX - rect.left}px`;
      this.tip.style.top = `${event.clientY - rect.top}px`;
    }
    this.highlight(slot);
  }
}
