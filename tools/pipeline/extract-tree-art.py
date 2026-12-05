"""Passive tree art: PoB2's node icons and frames, packed into WebP atlases for the web tree.

PoB2 ships the game's tree art as zstd-compressed DDS texture arrays (BC1 or BC7, DX10 header)
in vendor/pob2/src/TreeData/<version>/, and tree.json's ddsCoords maps each asset name to its
file and 1-based array layer. This decodes only the layers the main tree uses (listed in the
catalogue that extract-tree.mjs writes), masks icons to a circle as the game shows them, and
shelf-packs everything into 2048x2048 pages.

Output: apps/web/public/catalog/tree-art/<version>/atlas-<n>.webp and manifest.json, which maps
each asset name to [page, x, y, width, height].

Needs Python 3.14+ (compression.zstd) and Pillow with BCn decoding: pip install pillow==13.0.0
Run after `pnpm catalog:tree`: python tools/pipeline/extract-tree-art.py
"""

import json
import struct
import sys
from compression import zstd
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
CATALOG = ROOT / "apps" / "web" / "public" / "catalog"
PAGE = 2048
PAD = 4  # transparent gutter, so neighbours don't bleed in when the GPU filters or mipmaps
DXGI_BC1 = (71, 72)  # BC1_UNORM, BC1_UNORM_SRGB; everything else in TreeData is BC7


def read_layers(path: Path):
    """Returns (width, height, layer(i) -> RGBA image) for a .dds.zst texture array."""
    data = zstd.decompress(path.read_bytes())
    if data[:4] != b"DDS " or data[84:88] != b"DX10":
        raise ValueError(f"{path.name}: not a DX10 DDS file")
    height, width = struct.unpack_from("<II", data, 12)
    mips = max(struct.unpack_from("<I", data, 28)[0], 1)
    dxgi = struct.unpack_from("<I", data, 128)[0]
    count = struct.unpack_from("<I", data, 140)[0]
    block = 8 if dxgi in DXGI_BC1 else 16
    mode = 1 if dxgi in DXGI_BC1 else 7
    sizes = [((max(width >> m, 1) + 3) // 4) * ((max(height >> m, 1) + 3) // 4) * block for m in range(mips)]
    stride = sum(sizes)  # each array slice holds its full mip chain
    if 148 + stride * count != len(data):
        raise ValueError(f"{path.name}: unexpected size for {count} layers of {width}x{height}")

    def layer(index: int) -> Image.Image:
        start = 148 + stride * index
        return Image.frombytes("RGBA", (width, height), data[start : start + sizes[0]], "bcn", (mode,))

    return width, height, layer


def circle_mask(image: Image.Image) -> Image.Image:
    """Clips square icon art to an anti-aliased circle, as the game draws passive icons."""
    scale = 4
    w, h = image.size
    big = Image.new("L", (w * scale, h * scale), 0)
    ImageDraw.Draw(big).ellipse((0, 0, w * scale - 1, h * scale - 1), fill=255)
    mask = big.resize((w, h), Image.Resampling.LANCZOS)
    out = image.copy()
    out.putalpha(ImageChops.multiply(out.getchannel("A"), mask))
    return out


def pack(images: dict[str, Image.Image]):
    """Shelf packing, tallest first. Returns (pages, {name: [page, x, y, w, h]})."""
    order = sorted(images, key=lambda n: (-images[n].height, -images[n].width, n))
    pages: list[Image.Image] = []
    placed: dict[str, list[int]] = {}
    x = y = shelf = 0
    for name in order:
        img = images[name]
        w, h = img.width + PAD * 2, img.height + PAD * 2
        if not pages or x + w > PAGE:
            x, y, shelf = 0, y + shelf, 0
        if not pages or y + h > PAGE:
            pages.append(Image.new("RGBA", (PAGE, PAGE), (0, 0, 0, 0)))
            x = y = shelf = 0
        pages[-1].paste(img, (x + PAD, y + PAD))
        placed[name] = [len(pages) - 1, x + PAD, y + PAD, img.width, img.height]
        x += w
        shelf = max(shelf, h)
    # Trim the last page to the rows it uses, rounded up to a power of two for mipmapping.
    used = max(p[2] + p[4] + PAD for p in placed.values() if p[0] == len(pages) - 1)
    height = 1 << (used - 1).bit_length()
    pages[-1] = pages[-1].crop((0, 0, PAGE, min(PAGE, height)))
    return pages, placed


def main() -> None:
    catalog = json.loads((CATALOG / "tree-latest.json").read_text(encoding="utf-8"))
    version = catalog["version"]
    tree_dir = ROOT / "vendor" / "pob2" / "src" / "TreeData" / version
    coords: dict[str, dict[str, int]] = json.loads((tree_dir / "tree.json").read_text(encoding="utf-8"))["ddsCoords"]
    where = {name: (file, index) for file, names in coords.items() for name, index in names.items()}

    # The main tree only: ascendancies get their own view later.
    nodes = [n for n in catalog["nodes"] if not n.get("a")]
    icons = sorted({n["i"] for n in nodes if n.get("i")})
    frames = sorted({name for n in nodes if "f" in n for name in catalog["frames"][n["f"]]})

    missing = [name for name in icons + frames if name not in where]
    if missing:
        print(f"Not in ddsCoords, drawn without art: {', '.join(missing)}", file=sys.stderr)

    by_file: dict[str, list[str]] = {}
    for name in icons + frames:
        if name in where:
            by_file.setdefault(where[name][0], []).append(name)

    images: dict[str, Image.Image] = {}
    icon_set = set(icons)
    for file, names in sorted(by_file.items()):
        _, _, layer = read_layers(tree_dir / file)
        for name in names:
            art = layer(where[name][1] - 1)
            images[name] = circle_mask(art) if name in icon_set else art

    pages, sprites = pack(images)
    out = CATALOG / "tree-art" / version
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("atlas-*.webp"):
        old.unlink()
    files = []
    total = 0
    for i, page in enumerate(pages):
        name = f"atlas-{i}.webp"
        page.save(out / name, "WEBP", quality=88, alpha_quality=100, method=6)
        files.append(name)
        total += (out / name).stat().st_size
    manifest = {"version": version, "pages": files, "sprites": sprites}
    (out / "manifest.json").write_text(json.dumps(manifest, separators=(",", ":")), encoding="utf-8")
    print(
        f"tree art {version}: {len(icons)} icons and {len(frames)} frames from {len(by_file)} textures, "
        f"{len(pages)} pages, {total / 1e6:.1f} MB"
    )


if __name__ == "__main__":
    main()
