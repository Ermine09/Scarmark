/**
 * Folding the blocks of the Containers tab: a click on the name of a container hides what it holds, a second one shows it again; the container itself does not open on a click (row-clicks.mjs), the pen icon edits it. On the screen only: the sheet keeps which containers are folded and puts that back every time the tab is drawn again.
 */

/** Fold or unfold the containers under `root` on a click on the name, and put back the folds the sheet remembers. */
export function wireContainerFold(sheet, root) {
  const folded = (sheet.foldedContainers ??= new Set());
  for (const block of root.querySelectorAll(".container-block[data-item-id]")) {
    const id = block.dataset.itemId;
    block.classList.toggle("sm-folded", folded.has(id));
    block.querySelector(".container-name")?.addEventListener("click", () => {
      if (!folded.delete(id)) folded.add(id);
      block.classList.toggle("sm-folded", folded.has(id));
    });
  }
}
