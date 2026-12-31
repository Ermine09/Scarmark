/** Lay out the compact lists of a pair with the real style sheets in headless Chrome and report every row that breaks onto a second line or leaves its list. Run by hand: npm run check:layout (CHROME overrides the browser path). The markup is a stand-in: keep its classes in step with the templates. */
/* global document, getComputedStyle -- probe() runs in the page. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const styles = JSON.parse(readFileSync("system.json", "utf8")).styles.map(style => style.src ?? style);
const span = (cls, text = "1") => `<span class="${cls}">${text}</span>`;
const actions = span("col-actions", "<a>a</a><a>b</a><a>c</a>");
const rows = (cls, cells) => `<li class="${cls}">${cells}</li>`.repeat(3);
const list = (cls, cells) => `<div class="gear-section ${cls}"><div class="gear-section-header">${cells}</div><ol class="gear-list">${rows("gear-entry", cells)}</ol></div>`;
const name = span("col-name", "Lano konopné, velmi dlouhé a pevné");
const impacts = span("col-num fold-2").repeat(4);
const gear = list("gear-section--fold sm-compact", name + span("col-qty") + span("col-weight fold-2", "12.5") + span("col-notes") + actions);
const melee = list("gear-section--melee sm-compact", name + span("col-num").repeat(3) + impacts + span("col-num").repeat(2) + span("col-notes") + actions);
const missile = list("gear-section--missile sm-compact", name + span("col-num").repeat(2) + impacts + span("col-num") + span("col-notes") + actions);
const skillCells = span("col-title", "Šplhání po skalách") + span("col-sb") + span("col-ml") + span("col-eml") + span("col-notes") + actions;
const skills = `<div class="skills-category sm-compact"><div class="skills-category-header">${skillCells}</div><ol class="skills-list">${rows("skill-entry", skillCells)}</ol></div>`;
const bag = `<div class="container-block sm-folded"><ol class="gear-list container-contents sm-compact">${rows("gear-entry", name + span("col-qty") + span("col-weight") + actions)}</ol></div>`;
const tab = (cls, block) => `<div class="tab ${cls} active"><div class="layout-cols"><div class="layout-row sm-layout-pair"><div class="layout-stack">${block}</div><div class="layout-stack">${block}</div></div></div></div>`;
const probe = () => {
  const bad = new Set();
  for (const row of document.querySelectorAll(".sm-compact :is(.gear-section-header, .gear-entry, .skills-category-header, .skill-entry)")) {
    const list = row.closest(".sm-compact").getBoundingClientRect();
    const cells = [...row.children].map(cell => cell.getBoundingClientRect()).filter(rect => rect.width);
    if (!cells.length) continue; // a folded list
    const middles = cells.map(rect => rect.top + rect.height / 2);
    const broken = Math.max(...middles) - Math.min(...middles) > 8 || cells.some(rect => rect.right > list.right + 1) || cells[0].width < 60;
    if (broken) bad.add(`${row.closest(".tab").className}: ${row.closest(".sm-compact").className}`);
  }
  const folded = document.querySelector(".container-block.sm-folded > .container-contents");
  if (getComputedStyle(folded).display !== "none") bad.add("a folded bag still shows its contents");
  document.body.textContent = `RESULT[${[...bad].join("; ") || "OK"}]`;
};
const html = `<!doctype html><meta charset="utf-8">${styles.map(src => `<link rel="stylesheet" href="${pathToFileURL(path.resolve(src))}">`).join("")}<body class="scarmark sheet actor" style="width:800px">${tab("gear", gear)}${tab("containers", bag)}${tab("combat", melee)}${tab("combat", missile)}${tab("skills", skills)}<script>addEventListener("load", ${probe})</script>`;

const dir = mkdtempSync(path.join(tmpdir(), "sm-layout-"));
try {
  const page = path.join(dir, "page.html");
  writeFileSync(page, html);
  const dom = execFileSync(chrome, ["--headless", "--allow-file-access-from-files", `--user-data-dir=${path.join(dir, "profile")}`, "--window-size=820,900", "--dump-dom", pathToFileURL(page).href], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60000 });
  const result = dom.match(/RESULT\[([^\]]*)\]/)?.[1] ?? "no result from the browser";
  console.log(`layout check: ${result}`);
  process.exitCode = result === "OK" ? 0 : 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
