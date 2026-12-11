"""The passive tree's pictures, as the game draws them: node icons and frames.

Path of Building for PoE2 (github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2, MIT licence)
ships the game's tree art as texture sheets (zstd-compressed DDS arrays, BC1 and BC7). This
reads the ones the Tree tab needs and writes two WebP atlases and a map:

    python tools/data/build-tree-art.py      (pnpm data runs it after build-tree.mjs)

Needs Python 3.14+ (for compression.zstd) and Pillow with WebP. Output, all committed:
    public/data/tree-art/icons.webp   every node's icon, 64x64 cells
    public/data/tree-art/frames.webp  node frames (normal, notable, keystone, jewel, each
                                      ascendancy's), in three states, and the class start ring
    public/data/tree-art/art.json     { cell, icons: { nodeId: cell }, attributes: [str, dex, int cells], frames: { name: [x, y, w, h] },
                                        overlay: { ascNodeId: [unalloc, path, alloc] } }
Art (c) Grinding Gear Games, used as fan content (see docs/NOTICE.md).
"""

import io
import json
import struct
import sys
import urllib.request
from compression import zstd
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "data" / "tree-art"
REPO = "PathOfBuildingCommunity/PathOfBuilding-PoE2"
HEADERS = {"User-Agent": "Exile Companion data build (https://poe2.ritzcar.dev)"}
CELL = 64
COLS = 32


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read()


def newest_version() -> str:
    dirs = json.loads(get(f"https://api.github.com/repos/{REPO}/contents/src/TreeData?ref=dev"))
    names = [d["name"] for d in dirs if d["type"] == "dir" and all(p.isdigit() for p in d["name"].split("_"))]
    return max(names, key=lambda n: [int(p) for p in n.split("_")])


class Sheet:
    """A DDS texture array: pick one layer at one mip level as a Pillow image."""

    BLOCK = {71: 8, 72: 8, 98: 16, 99: 16}

    def __init__(self, raw: bytes):
        data = zstd.decompress(raw)
        if data[:4] != b"DDS ":
            raise ValueError("not a DDS file")
        self.data = data
        self.height, self.width = struct.unpack_from("<II", data, 12)
        self.mips = max(struct.unpack_from("<I", data, 28)[0], 1)
        fourcc = data[84:88]
        if fourcc != b"DX10":
            raise ValueError(f"unexpected DDS format {fourcc!r}")
        self.dxgi, _dim, _misc, self.layers = struct.unpack_from("<IIII", data, 128)
        self.layers = max(self.layers, 1)
        self.block = self.BLOCK[self.dxgi]
        self.start = 148

    def _mip_size(self, m: int) -> int:
        w = max(self.width >> m, 1)
        h = max(self.height >> m, 1)
        return max((w + 3) // 4, 1) * max((h + 3) // 4, 1) * self.block

    def image(self, layer: int, mip: int = 0) -> Image.Image:
        chain = sum(self._mip_size(m) for m in range(self.mips))
        offset = self.start + layer * chain + sum(self._mip_size(m) for m in range(mip))
        size = self._mip_size(mip)
        w = max(self.width >> mip, 1)
        h = max(self.height >> mip, 1)
        # A one-layer, one-mip DDS that Pillow can open.
        header = bytearray(148)
        header[0:4] = b"DDS "
        struct.pack_into("<IIIIIII", header, 4, 124, 0x1 | 0x2 | 0x4 | 0x1000, h, w, size, 0, 1)
        struct.pack_into("<II", header, 76, 32, 0x4)
        header[84:88] = b"DX10"
        struct.pack_into("<I", header, 108, 0x1000)
        struct.pack_into("<IIIII", header, 128, self.dxgi, 3, 0, 1, 0)
        img = Image.open(io.BytesIO(bytes(header) + self.data[offset : offset + size]))
        img.load()
        return img.convert("RGBA")


def main():
    version = sys.argv[1] if len(sys.argv) > 1 else newest_version()
    base = f"https://raw.githubusercontent.com/{REPO}/dev/src/TreeData/{version}/"
    tree = json.loads(get(base + "tree.json"))
    coords = tree["ddsCoords"]
    sheets: dict[str, Sheet] = {}

    def sheet(name: str) -> Sheet:
        if name not in sheets:
            print(f"  {name}")
            sheets[name] = Sheet(get(base + name))
        return sheets[name]

    def find(key: str, prefix: str):
        """The sheet (largest first) that holds a sprite, and where."""
        hits = [s for s in coords if s.startswith(prefix) and key in coords[s]]
        hits.sort(key=lambda s: -int(s.split("_")[1]))
        return (hits[0], coords[hits[0]][key]) if hits else (None, None)

    # ---- Icons: every passive's picture at 64x64 (the 128 sheets' second mip is 64). ----
    icon_cells: dict[str, int] = {}
    node_icons: dict[str, int] = {}
    for nid, n in tree["nodes"].items():
        icon = n.get("icon")
        if not icon or n.get("isOnlyImage") or not n.get("name"):
            continue
        if icon not in icon_cells:
            name, _ = find(icon, "skills_")
            if not name:
                continue
            icon_cells[icon] = len(icon_cells)
        node_icons[nid] = icon_cells[icon]

    # Attribute nodes show the attribute the player picked: Strength, Dexterity, Intelligence.
    attr_icons: list[int] = []
    for n in tree["nodes"].values():
        if n.get("isAttribute") and n.get("options"):
            for o in n["options"]:
                if o["icon"] not in icon_cells and find(o["icon"], "skills_")[0]:
                    icon_cells[o["icon"]] = len(icon_cells)
                attr_icons.append(icon_cells.get(o["icon"], -1))
            break

    rows = (len(icon_cells) + COLS - 1) // COLS
    atlas = Image.new("RGBA", (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    print(f"icons: {len(icon_cells)}")
    for icon, cell in icon_cells.items():
        name, index = find(icon, "skills_")
        s = sheet(name)
        mip = 0
        while (s.width >> mip) > CELL and mip + 1 < s.mips:
            mip += 1
        img = s.image(index - 1, mip)
        if img.size != (CELL, CELL):
            img = img.resize((CELL, CELL), Image.LANCZOS)
        atlas.paste(img, ((cell % COLS) * CELL, (cell // COLS) * CELL))
    OUT.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT / "icons.webp", "WEBP", quality=82, method=6)

    # ---- Frames: the four main kinds, every ascendancy's, the class start ring. ----
    wanted = []
    for kind in tree["nodeOverlay"].values():
        wanted += [kind["unalloc"], kind["path"], kind["alloc"]]
    overlay: dict[str, list[str]] = {}
    for nid, n in tree["nodes"].items():
        o = n.get("nodeOverlay")
        if n.get("ascendancyName") and o:
            overlay[nid] = [o["unalloc"], o["path"], o["alloc"]]
            wanted += overlay[nid]
    wanted.append("PSStartNodeBackgroundInactive")

    sprites: list[tuple[str, Image.Image]] = []
    for key in dict.fromkeys(wanted):
        name, c = find(key, "group-background_")
        if not name:
            name, c = find(key, "jewel-sockets_")
        if not name or not isinstance(c, list):
            print(f"  no frame {key}")
            continue
        x, y, w, h, layer = c
        img = sheet(name).image(layer - 1).crop((x, y, x + w, y + h))
        # Half size is plenty for the screen and keeps the download small.
        img = img.resize((max(w // 2, 1), max(h // 2, 1)), Image.LANCZOS)
        sprites.append((key, img))
    overlay = {k: v for k, v in overlay.items() if all(f in dict(sprites) for f in v)}

    # Shelf-pack the frames into one sheet, tallest first.
    sprites.sort(key=lambda s: -s[1].height)
    width = 1024
    placed: dict[str, list[int]] = {}
    x = y = shelf = 0
    for key, img in sprites:
        if x + img.width > width:
            x, y, shelf = 0, y + shelf + 1, 0
        placed[key] = [x, y, img.width, img.height]
        x += img.width + 1
        shelf = max(shelf, img.height)
    sheet_img = Image.new("RGBA", (width, y + shelf), (0, 0, 0, 0))
    for key, img in sprites:
        px, py, _, _ = placed[key]
        sheet_img.paste(img, (px, py))
    sheet_img.save(OUT / "frames.webp", "WEBP", quality=88, method=6)
    print(f"frames: {len(placed)}")

    (OUT / "art.json").write_text(
        json.dumps(
            {
                "source": f"https://github.com/{REPO}",
                "version": version,
                "cell": CELL,
                "cols": COLS,
                "icons": node_icons,
                "attributes": attr_icons,
                "frames": placed,
                "overlay": overlay,
            },
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    for f in ("icons.webp", "frames.webp", "art.json"):
        print(f"{f}: {(OUT / f).stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
