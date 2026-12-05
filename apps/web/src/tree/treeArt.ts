// PoB2's passive tree art (node icons and frames), packed into WebP atlases by
// tools/pipeline/extract-tree-art.py. The tree falls back to line art when it's missing.
import { ImageSource, Rectangle, Texture } from "pixi.js";

interface Manifest {
  version: string;
  pages: string[];
  /** Asset name → [page, x, y, width, height]. */
  sprites: Record<string, [number, number, number, number, number]>;
}

/** Asset name (an icon path or a frame name such as "NotableFrameAllocated") → texture. */
export type TreeArt = Map<string, Texture>;

// onload rather than decode(): decode() can wait until a background tab is shown, which kept
// the tree on "Loading" in a tab opened behind another.
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Couldn't load ${url}`));
    img.src = url;
  });
}

/**
 * Loads the art for one tree version. Images load as plain <img> elements rather than through
 * Pixi's Assets, whose blob workers the Content-Security-Policy doesn't allow.
 */
export async function loadTreeArt(version: string): Promise<TreeArt | null> {
  const base = `${import.meta.env.BASE_URL}catalog/tree-art/${version}/`;
  try {
    const res = await fetch(`${base}manifest.json`);
    if (!res.ok) return null;
    const manifest = (await res.json()) as Manifest;
    if (manifest.version !== version) return null;
    const sources = await Promise.all(
      manifest.pages.map(
        async (page) =>
          new ImageSource({
            resource: await loadImage(base + page),
            // Zoomed out, a 128 px icon covers a few pixels: mipmaps keep it from shimmering.
            autoGenerateMipmaps: true,
            scaleMode: "linear",
            mipmapFilter: "linear",
            label: `tree-art/${page}`,
          }),
      ),
    );
    const art: TreeArt = new Map();
    for (const [name, [page, x, y, w, h]] of Object.entries(manifest.sprites)) {
      art.set(name, new Texture({ source: sources[page], frame: new Rectangle(x, y, w, h) }));
    }
    return art;
  } catch {
    return null;
  }
}
