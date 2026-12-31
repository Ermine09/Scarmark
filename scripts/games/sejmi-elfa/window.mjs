/**
 * Sejmi elfa: the window of one player. The player picks a skill, clicks on the picture to aim and shoots; what `shoot` answers (where the shot landed) is drawn as a rhombus on the picture, with the circles the shot could have landed in. The window does not roll or score: `shoot` does, so it serves the game played alone (game.mjs) and the challenge (challenge.mjs) alike.
 *
 * Needs Foundry (not tested outside it).
 */
import { IMAGE, PARTS, RHOMBUS, TEXTS, ZOOM } from "./config.mjs";
import { picture } from "./pictures.mjs";
import { esc } from "../../../module/helpers/escape.mjs";

const { ApplicationV2 } = foundry.applications.api;

const STYLE = `
  .sejmi-elfa { display: flex; gap: 12px; align-items: flex-start; }
  .sejmi-elfa .se-stage { flex: none; overflow: auto; max-width: min(70vw, 1100px); max-height: min(94vh, 1200px); border: 1px solid #0006; }
  .sejmi-elfa canvas { display: block; height: calc(var(--se-zoom, 1) * min(90vh, 1100px)); width: auto; aspect-ratio: ${IMAGE.width} / ${IMAGE.height}; cursor: crosshair; }
  .sejmi-elfa.done canvas, .sejmi-elfa.waiting canvas { cursor: default; }
  .sejmi-elfa .se-side { display: flex; flex-direction: column; gap: 8px; flex: none; width: 220px; min-width: 0; overflow-wrap: anywhere; }
  .sejmi-elfa .se-zoom { display: flex; gap: 6px; }
  .sejmi-elfa .se-zoom button { flex: 1; }
  .sejmi-elfa .se-result { min-height: 3em; font-weight: bold; }
  .sejmi-elfa .se-table { width: 100%; border-collapse: collapse; font-size: 0.9em; }
  .sejmi-elfa .se-table caption { text-align: left; font-weight: bold; }
  .sejmi-elfa .se-table td { padding: 0 2px; border-bottom: 1px solid #0002; }
  .sejmi-elfa .se-table td:last-child { text-align: right; }
  .sejmi-elfa .se-score { margin-top: auto; }
  .sejmi-elfa .se-score div { display: flex; justify-content: space-between; }
`;

export class ShotWindow extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ["scarmark", "sejmi-elfa-window"],
    position: { width: "auto", height: "auto" },
    window: { title: TEXTS.title, icon: "fa-solid fa-bullseye" },
    actions: { fire: ShotWindow.#onFire, next: ShotWindow.#onNext, zoomIn: ShotWindow.#onZoomIn, zoomOut: ShotWindow.#onZoomOut }
  };

  #config;
  /** Where the player aims: { x, y } in pixels of the image, or null. */
  #aim = null;
  /** The shot once fired, as `shoot` answered it. */
  #shot = null;
  #busy = false;
  /** After the player pressed "Continue": the window stays and waits for the next shot (see `ready`). */
  #waiting = false;
  #zoom = 0;
  #shots;
  #total;
  #timer = null;
  /** Set when the window closes by itself or by the game (not by the player's x): a player who closes the window leaves the game. */
  #quiet = false;

  /**
   * @param {object} config
   * @param {string} config.who the name of the character that shoots
   * @param {{key: string, name: string}[]} config.skills the skills to pick from
   * @param {(shot: {key: string, aim: {x: number, y: number}}) => Promise<object|null>} config.shoot takes the shot: { landing, ring, points, text }, or null when it could not be taken (the player aims again)
   * @param {string} [config.title] the title of the window
   * @param {number} [config.offset] how many such windows are open already: this one stands that many steps aside
   * @param {string} [config.header] a line above the skill (which shot of how many)
   * @param {number} [config.shots] the shots taken before this window, and `total` the points they came to
   * @param {boolean} [config.again] after a shot the button is "Next try" (the same window goes on) and not "Continue" (`onContinue` is called and the window waits for the next shot, see `ready`)
   * @param {() => void} [config.onContinue] called when the player pressed "Continue"
   * @param {number} [config.end] when the window closes by itself (a time in ms)
   * @param {(closed: {quit: boolean}) => void} [config.onClose] called when the window has closed; `quit` is true when the player closed it (the x), false when it closed by itself (`end`) or by `finish`
   */
  constructor(config) {
    super({ window: { title: config.title ?? TEXTS.title }, ...(config.offset ? { position: { left: 60 * config.offset, top: 40 * config.offset } } : {}) });
    this.#config = { again: true, ...config };
    this.#shots = config.shots ?? 0;
    this.#total = config.total ?? 0;
  }

  async _renderHTML() {
    const { who, skills, header } = this.#config;
    const options = skills.map(skill => `<option value="${esc(skill.key)}">${esc(skill.name)}</option>`).join("");
    const pointRows = PARTS.filter(part => part.points !== 0).map(part => `<tr><td>${esc(part.label)}</td><td>${part.points}</td></tr>`).join("");
    const template = document.createElement("template");
    template.innerHTML = `
      <div class="sejmi-elfa">
        <style>${STYLE}</style>
        <div class="se-stage"><canvas width="${IMAGE.width}" height="${IMAGE.height}"></canvas></div>
        <div class="se-side">
          <div class="se-header"><strong>${esc(header ?? "")}</strong></div>
          <div class="se-zoom">
            <button type="button" data-action="zoomOut">${esc(TEXTS.zoomOut)}</button>
            <button type="button" data-action="zoomIn">${esc(TEXTS.zoomIn)}</button>
          </div>
          <div><strong>${esc(TEXTS.character)}:</strong> ${esc(who)}</div>
          <label>${esc(TEXTS.skill)}<select name="skill">${options}</select></label>
          <div class="se-result"></div>
          <button type="button" data-action="fire" disabled>${esc(TEXTS.fire)}</button>
          <button type="button" data-action="next" hidden>${esc(this.#config.again ? TEXTS.again : TEXTS.continue)}</button>
          <table class="se-table"><caption>${esc(TEXTS.pointsTable)}</caption>${pointRows}</table>
          <div class="se-score">
            <div><span>${esc(TEXTS.shots)}</span><span class="se-shots"></span></div>
            <div><span>${esc(TEXTS.total)}</span><strong class="se-points"></strong></div>
          </div>
        </div>
      </div>`;
    return template.content.firstElementChild;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  async _onRender() {
    this.#canvas.addEventListener("click", event => this.#onAim(event));
    if (this.#config.end && !this.#timer) this.#timer = globalThis.setTimeout(() => this.finish(), Math.max(0, this.#config.end - Date.now()));
    this.#sync();
    try {
      await this.#draw();
    } catch (error) {
      console.error("Sejmi elfa |", error);
      ui.notifications.error(TEXTS.maskFailed);
    }
  }

  /** Change the time the window closes by itself at (a time in ms). */
  extend(end) {
    globalThis.clearTimeout(this.#timer);
    this.#config.end = end;
    this.#timer = globalThis.setTimeout(() => this.finish(), Math.max(0, end - Date.now()));
  }

  /** Close the window on purpose (the time is up, the game is over): not the player leaving. */
  finish() {
    this.#quiet = true;
    return this.close();
  }

  /**
   * The next shot of the same window (a challenge asks for one shot after another): the aim and the last shot are cleared, the header and the score are what the game says, and the window closes by itself at `end`.
   * @param {{header: string, shots: number, total: number, end: number}} next
   */
  ready({ header, shots, total, end }) {
    this.#config.header = header;
    this.#shots = shots;
    this.#total = total;
    this.#aim = null;
    this.#shot = null;
    this.#waiting = false;
    this.extend(end);
    if (!this.rendered) return;
    this.#sync();
    this.#draw();
  }

  /** The player has seen the shot: the window stays open, waiting for the next one, and closes by itself at `end` when it does not come. */
  wait(end) {
    this.#waiting = true;
    this.extend(end);
    if (this.rendered) this.#sync();
  }

  async _onClose() {
    globalThis.clearTimeout(this.#timer);
    this.#config.onClose?.({ quit: !this.#quiet });
  }

  get #canvas() { return this.element.querySelector("canvas"); }

  /** The place of the image a click was on (the canvas is shown smaller than the image). */
  #imagePoint(event) {
    const box = this.#canvas.getBoundingClientRect();
    return {
      x: Math.round((event.clientX - box.left) * IMAGE.width / box.width),
      y: Math.round((event.clientY - box.top) * IMAGE.height / box.height)
    };
  }

  #onAim(event) {
    if (this.#shot || this.#busy || this.#waiting) return;
    this.#aim = this.#imagePoint(event);
    this.#sync();
    this.#draw();
  }

  /** The text, the buttons and the score follow the state. */
  #sync() {
    const root = this.element;
    const result = root.querySelector(".se-result");
    root.querySelector(".sejmi-elfa").classList.toggle("done", !!this.#shot);
    root.querySelector(".sejmi-elfa").classList.toggle("waiting", this.#waiting);
    root.querySelector(".se-header strong").textContent = this.#config.header ?? "";
    result.textContent = this.#waiting ? TEXTS.waitingOthers : this.#shot ? this.#shot.text : (this.#busy ? TEXTS.rolling : (this.#aim ? TEXTS.aimed : TEXTS.aimHint));
    root.querySelector("[data-action=fire]").disabled = !this.#aim || !!this.#shot || this.#busy;
    root.querySelector("[data-action=fire]").hidden = !!this.#shot || this.#waiting;
    root.querySelector("[data-action=next]").hidden = !this.#shot || this.#waiting;
    root.querySelector("[name=skill]").disabled = !!this.#shot || this.#busy || this.#waiting;
    root.querySelector(".se-shots").textContent = this.#shots;
    root.querySelector(".se-points").textContent = this.#total;
  }

  /** The picture is larger by the zoom of the step; the view centres on the aim, or on the head of the elf. */
  #applyZoom() {
    const stage = this.element.querySelector(".se-stage");
    const canvas = this.#canvas;
    canvas.style.setProperty("--se-zoom", ZOOM.steps[this.#zoom]);
    const place = this.#aim ?? ZOOM.centre;
    stage.scrollLeft = place.x / IMAGE.width * canvas.clientWidth - stage.clientWidth / 2;
    stage.scrollTop = place.y / IMAGE.height * canvas.clientHeight - stage.clientHeight / 2;
  }

  /** The picture, the aim and, after the shot, the circles it could have landed in and the rhombus where it landed. */
  async #draw() {
    const context = this.#canvas.getContext("2d");
    context.drawImage(await picture(IMAGE.file), 0, 0);
    if (this.#aim) this.#drawAim(context, this.#aim);
    if (this.#shot) {
      for (const radius of [this.#shot.ring.inner, this.#shot.ring.outer]) if (radius > 0) this.#drawSpread(context, this.#aim, radius);
      this.#drawRhombus(context, this.#shot.landing);
    }
  }

  #drawAim(context, { x, y }) {
    context.save();
    context.lineWidth = 3;
    context.strokeStyle = "#fff";
    context.shadowColor = "#000";
    context.shadowBlur = 4;
    context.beginPath();
    context.arc(x, y, 10, 0, 2 * Math.PI);
    context.moveTo(x - 20, y); context.lineTo(x + 20, y);
    context.moveTo(x, y - 20); context.lineTo(x, y + 20);
    context.stroke();
    context.restore();
  }

  #drawSpread(context, { x, y }, radius) {
    context.save();
    context.setLineDash([10, 8]);
    context.lineWidth = 2;
    context.strokeStyle = "#ffffffcc";
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.stroke();
    context.restore();
  }

  #drawRhombus(context, { x, y }) {
    const { half, lineWidth, color, fill: fillColor } = RHOMBUS;
    context.save();
    context.beginPath();
    context.moveTo(x, y - half); context.lineTo(x + half, y); context.lineTo(x, y + half); context.lineTo(x - half, y);
    context.closePath();
    context.fillStyle = fillColor;
    context.fill();
    context.lineWidth = lineWidth;
    context.strokeStyle = color;
    context.stroke();
    context.restore();
  }

  /** Take the shot the player aimed: `shoot` rolls and scores it, the window shows what it came to. */
  async #shoot() {
    this.#busy = true;
    this.#sync();
    let shot = null;
    try {
      shot = await this.#config.shoot({ key: this.element.querySelector("[name=skill]").value, aim: this.#aim });
    } finally {
      this.#busy = false;
    }
    if (!this.rendered) return;   // the window was closed while the shot was rolled
    if (shot) {
      this.#shot = shot;
      this.#shots += 1;
      this.#total += shot.points;
    }
    this.#sync();
    await this.#draw();
  }

  static #onZoomIn() {
    this.#zoom = Math.min(ZOOM.steps.length - 1, this.#zoom + 1);
    this.#applyZoom();
  }

  static #onZoomOut() {
    this.#zoom = Math.max(0, this.#zoom - 1);
    this.#applyZoom();
  }

  static #onFire() {
    if (this.#aim && !this.#shot && !this.#busy && !this.#waiting) return this.#shoot();
  }

  static #onNext() {
    if (!this.#config.again) return this.#config.onContinue?.();
    this.#aim = null;
    this.#shot = null;
    this.#sync();
    return this.#draw();
  }
}
