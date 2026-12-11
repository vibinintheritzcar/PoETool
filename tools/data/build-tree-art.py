"""The passive tree's pictures, as the game draws them: node icons and frames.

Grinding Gear Games' official tree export (github.com/grindinggear/poe2-skilltree-export) ships
the tree art as WebP sprite sheets with a JSON map each, at half the game's size (one pixel per
tree unit). This cuts out what the Tree tab needs and writes two atlases and a map:

    python tools/data/build-tree-art.py      (pnpm data runs it after build-tree.mjs)

It builds the newest patch into tree-art/ and the patch before into tree-art-<version>/ (e.g.
tree-art-0_5/), matching tree.json and tree-<version>.json.

Needs Python 3 and Pillow with WebP. Output, all committed:
    public/data/tree-art/icons.webp   every node's icon, 64x64 cells
    public/data/tree-art/frames.webp  node frames (normal, notable, keystone, jewel, ascendancy
                                      small/notable/choice), in three states, and the class start ring
    public/data/tree-art/art.json     { cell, icons: { nodeId: cell }, attributes: [str, dex, int cells], frames: { name: [x, y, w, h] },
                                        overlay: { ascNodeId: [unalloc, path, alloc] } }
Art (c) Grinding Gear Games, used as fan content (see docs/NOTICE.md).
"""

import io
import json
import os
import sys
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "data" / "tree-art"
REPO = "grindinggear/poe2-skilltree-export"
HEADERS = {"User-Agent": "Exile Companion data build (https://poe2.ritzcar.dev)"}
CELL = 64
COLS = 32
# The class start ring keeps the size the Tree tab was laid out for (it clears the ascendancy
# circle in the middle). The export only has the large ring around the whole centre, so it is
# drawn smaller.
START_SIZE = 263


def get(url: str) -> bytes:
    headers = dict(HEADERS)
    # In CI the workflow's token lifts GitHub's limit for anonymous API calls.
    if os.environ.get("GITHUB_TOKEN") and url.startswith("https://api.github.com/"):
        headers["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read()


def short(tag: str) -> str:
    return "_".join(tag.split(".")[:2])


def release_tags() -> list[str]:
    """The newest release and the last release of the patch before, e.g. ["1.0.0", "0.5.5"]."""
    releases = json.loads(get(f"https://api.github.com/repos/{REPO}/releases?per_page=50"))
    tags = [r["tag_name"] for r in releases if not r["draft"] and not r["prerelease"]]
    tags = sorted((t for t in tags if all(p.isdigit() for p in t.split("."))), key=lambda t: [int(p) for p in t.split(".")])
    newest = tags[-1]
    older = [t for t in tags if short(t) != short(newest)]
    return [newest] + older[-1:]


def main():
    tags = sys.argv[1:] or release_tags()
    for i, tag in enumerate(tags):
        build(tag, OUT if i == 0 else OUT.with_name(f"tree-art-{short(tag)}"))


def build(tag: str, out: Path):
    print(f"{tag} -> {out.name}/")
    base = f"https://raw.githubusercontent.com/{REPO}/{tag}/"
    tree = json.loads(get(base + "data.json"))
    sheets: dict[str, tuple[Image.Image, dict]] = {}

    def sheet(name: str):
        if name not in sheets:
            print(f"  {name}")
            img = Image.open(io.BytesIO(get(f"{base}assets/{name}.webp"))).convert("RGBA")
            frames = json.loads(get(f"{base}assets/{name}.json"))["frames"]
            sheets[name] = (img, frames)
        return sheets[name]

    def sprite(name: str, key: str):
        img, frames = sheet(name)
        f = frames.get(key)
        if not f:
            return None
        r = f["frame"]
        return img.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]))

    released = {a["id"] for c in tree["classes"] for a in c.get("ascendancies", []) if a.get("name")}

    # ---- Icons: every passive's picture at 64x64, from the sheet for its kind of node. ----
    def icon_sprite(icon: str, prefer: str):
        for prefix in dict.fromkeys([prefer, "notableActive", "keystoneActive", "normalActive"]):
            img = sprite("skills", f"{prefix}:{icon}")
            if img:
                return img
        return None

    icon_cells: dict[str, int] = {}
    icon_images: list[Image.Image] = []
    node_icons: dict[str, int] = {}

    def cell_for(icon: str, prefer: str) -> int:
        if icon not in icon_cells:
            img = icon_sprite(icon, prefer)
            if img is None:
                return -1
            icon_cells[icon] = len(icon_images)
            icon_images.append(img)
        return icon_cells[icon]

    for nid, n in tree["nodes"].items():
        icon = n.get("icon")
        if not icon or n.get("isMastery") or not n.get("name") or "classStartIndex" in n:
            continue
        if n.get("ascendancyId") and n["ascendancyId"] not in released:
            continue
        prefer = "keystoneActive" if n.get("isKeystone") else "notableActive" if n.get("isNotable") else "normalActive"
        c = cell_for(icon, prefer)
        if c >= 0:
            node_icons[nid] = c

    # Attribute nodes show the attribute the player picked: Strength, Dexterity, Intelligence.
    attr_icons = [
        cell_for(f"Art/2DArt/SkillIcons/passives/plus{a}.png", "normalActive") for a in ("strength", "dexterity", "intelligence")
    ]

    rows = (len(icon_images) + COLS - 1) // COLS
    atlas = Image.new("RGBA", (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    print(f"icons: {len(icon_images)}")
    for i, img in enumerate(icon_images):
        if img.size != (CELL, CELL):
            img = img.resize((CELL, CELL), Image.LANCZOS)
        atlas.paste(img, ((i % COLS) * CELL, (i // COLS) * CELL))
    out.mkdir(parents=True, exist_ok=True)
    atlas.save(out / "icons.webp", "WEBP", quality=82, method=6)

    # ---- Frames: the main kinds, ascendancy small/notable/choice, the class start ring. ----
    states = ("Unallocated", "CanAllocate", "Allocated")
    wanted = [
        "PSSkillFrame",
        "PSSkillFrameHighlighted",
        "PSSkillFrameActive",
        *(f"{kind}Frame{s}" for kind in ("Notable", "Keystone", "Jewel") for s in states),
        *(f"AscendancyFrame{kind}{s}" for kind in ("Normal", "Notable", "Multichoice") for s in states),        "AscendancyStartNode",
    ]
    sprites: list[tuple[str, Image.Image]] = []
    for key in wanted:
        img = sprite("frame", f"frame:{key}")
        if img is None:
            print(f"  no frame {key}")
            continue
        sprites.append((key, img))
    ring = sprite("group-background", "startNode:MainCircle")
    if ring is not None:
        sprites.append(("PSStartNodeBackgroundInactive", ring.resize((START_SIZE, START_SIZE), Image.LANCZOS)))
    have = {k for k, _ in sprites}

    overlay: dict[str, list[str]] = {}
    for nid, n in tree["nodes"].items():
        if not n.get("ascendancyId") or n["ascendancyId"] not in released:
            continue
        if n.get("isAscendancyStart"):
            if "AscendancyStartNode" in have:
                overlay[nid] = ["AscendancyStartNode"] * 3
            continue
        kind = "Multichoice" if n.get("isMultipleChoiceOption") else "Notable" if n.get("isNotable") else "Normal"
        names = [f"AscendancyFrame{kind}{s}" for s in states]
        if all(f in have for f in names):
            overlay[nid] = names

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
    sheet_img.save(out / "frames.webp", "WEBP", quality=88, method=6)
    print(f"frames: {len(placed)}")

    version = short(tag)
    (out / "art.json").write_text(
        json.dumps(
            {
                "source": f"https://github.com/{REPO}",
                "export": tag,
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
        print(f"{f}: {(out / f).stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
