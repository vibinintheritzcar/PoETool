// The game's passive tree art (node icons and frames), from public/data/tree-art/ (built from
// Path of Building's texture sheets by tools/data/build-tree-art.py). Loaded only by the Tree
// tab. Icons are cut to circles once, with a dimmed copy for passives not taken, as in game.

export interface ArtMap {
  version: string;
  cell: number;
  cols: number;
  /** Node id -> icon cell. */
  icons: Record<string, number>;
  /** Icon cells for an Attribute node's pick: Strength, Dexterity, Intelligence. */
  attributes?: number[];
  /** Frame name -> [x, y, w, h] in frames.webp (half the game's size: one pixel per tree unit). */
  frames: Record<string, [number, number, number, number]>;
  /** Ascendancy node id -> its frames [not taken, can take, taken]. */
  overlay: Record<string, [string, string, string]>;
}

export interface TreeArt {
  map: ArtMap;
  /** Icons, each cut to a circle. */
  lit: HTMLCanvasElement;
  /** The same, greyed and darkened for passives not taken. */
  dim: HTMLCanvasElement;
  frames: HTMLImageElement;
}

/** The frames for each kind of main-tree node: [not taken, can take, taken]. */
export const FRAMES: Record<string, [string, string, string]> = {
  s: ["PSSkillFrame", "PSSkillFrameHighlighted", "PSSkillFrameActive"],
  a: ["PSSkillFrame", "PSSkillFrameHighlighted", "PSSkillFrameActive"],
  n: ["NotableFrameUnallocated", "NotableFrameCanAllocate", "NotableFrameAllocated"],
  k: ["KeystoneFrameUnallocated", "KeystoneFrameCanAllocate", "KeystoneFrameAllocated"],
  j: ["JewelFrameUnallocated", "JewelFrameCanAllocate", "JewelFrameAllocated"],
};
export const START_FRAME = "PSStartNodeBackgroundInactive";

function image(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Couldn't load ${src}`));
    img.src = src;
  });
}

function circles(src: HTMLImageElement, map: ArtMap): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  // Keep only a circle in every cell.
  ctx.globalCompositeOperation = "destination-in";
  ctx.beginPath();
  const r = map.cell / 2;
  for (let y = 0; y < src.height; y += map.cell) {
    for (let x = 0; x < src.width; x += map.cell) {
      ctx.moveTo(x + r + r, y + r);
      ctx.arc(x + r, y + r, r - 0.5, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  return c;
}

function dimmed(lit: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = lit.width;
  c.height = lit.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(lit, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const grey = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
    // Mostly grey, a hint of the colour, and darker.
    px[i] = (grey * 0.8 + px[i] * 0.2) * 0.5;
    px[i + 1] = (grey * 0.8 + px[i + 1] * 0.2) * 0.5;
    px[i + 2] = (grey * 0.8 + px[i + 2] * 0.2) * 0.5;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

let cache: Promise<TreeArt> | undefined;

export function loadTreeArt(): Promise<TreeArt> {
  cache ??= (async () => {
    const res = await fetch("/data/tree-art/art.json");
    if (!res.ok) throw new Error(`tree art ${res.status}`);
    const map = (await res.json()) as ArtMap;
    const [icons, frames] = await Promise.all([image("/data/tree-art/icons.webp"), image("/data/tree-art/frames.webp")]);
    const lit = circles(icons, map);
    return { map, lit, dim: dimmed(lit), frames };
  })();
  cache.catch(() => (cache = undefined));
  return cache;
}
