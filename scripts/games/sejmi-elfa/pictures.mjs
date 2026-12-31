/**
 * Sejmi elfa: the pictures. Loads the background and the masks once, and reads the masks at a place. Needs the browser (Image, canvas); the pure part is rules.mjs.
 */
import { PARTS } from "./config.mjs";

const ART = new URL("./art/", import.meta.url);

/** The loaded pictures by file name: each loads once. */
const pictures = new Map();

/** @returns {Promise<HTMLImageElement>} the picture of art/ with this file name */
export function picture(file) {
  if (!pictures.has(file)) {
    pictures.set(file, new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(file));
      image.src = new URL(file, ART).href;
    }));
  }
  return pictures.get(file);
}

/** A 1 x 1 canvas the masks are read through: one pixel of a mask copied to it, its opacity read back. */
const probe = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });

function opacityAt(image, { x, y }) {
  probe.clearRect(0, 0, 1, 1);
  probe.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
  return probe.getImageData(0, 0, 1, 1).data[3];
}

/** The opacity of every mask at the place, by part key (what rules.mjs partHit reads). */
export async function sampleMasks(place) {
  const images = await Promise.all(PARTS.map(part => picture(part.file)));
  return Object.fromEntries(PARTS.map((part, index) => [part.key, opacityAt(images[index], place)]));
}
