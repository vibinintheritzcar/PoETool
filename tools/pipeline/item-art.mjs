// Item pictures for the item cards (D39, D41). RePoE (https://repoe-fork.github.io, an open export
// of PoE2's game files for tool developers) lists each base type's and unique's picture and hosts
// the pictures as WebP. This copies the ones Path of Building knows into apps/web/public/item-art/,
// with index.json mapping names to files, so the site serves them itself: players' browsers never
// contact RePoE or GGG. The pictures are committed; rerun this on patch day after `pnpm pob2:fetch`.
// Art © Grinding Gear Games, used under GGG's terms for fan sites (see NOTICE.md).
//
//   node tools/pipeline/item-art.mjs            fetch what's new or changed
//   FORCE=1 node tools/pipeline/item-art.mjs    fetch every picture again
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOURCE = "https://repoe-fork.github.io/poe2";
const OUT = join(ROOT, "apps", "web", "public", "item-art");
const POB_DATA = join(ROOT, "vendor", "pob2", "src", "Data");
const HEADERS = { "User-Agent": "POETool item picture catalogue (https://poe2.ritzcar.dev)" };
const force = process.env.FORCE === "1";

if (!existsSync(POB_DATA)) {
  console.error("vendor/pob2 is missing: run `pnpm pob2:fetch` first.");
  process.exit(1);
}

// The names Path of Building knows: base types in Data/Bases, uniques in Data/Uniques (each unique
// is a [[...]] block whose first line is its name).
const luaFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? luaFiles(join(dir, e.name)) : e.name.endsWith(".lua") ? [join(dir, e.name)] : [],
  );
const pobBases = new Set();
for (const file of luaFiles(join(POB_DATA, "Bases"))) {
  for (const m of readFileSync(file, "utf8").matchAll(/itemBases\["((?:[^"\\]|\\.)+)"\]/g)) pobBases.add(m[1].replace(/\\(.)/g, "$1"));
}
const pobUniques = new Set();
for (const file of luaFiles(join(POB_DATA, "Uniques"))) {
  for (const m of readFileSync(file, "utf8").matchAll(/\[\[\s*\r?\n([^\r\n]+)/g)) pobUniques.add(m[1].trim());
}

async function getJson(name) {
  const res = await fetch(`${SOURCE}/${name}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

const [bases, uniques] = await Promise.all([getJson("base_items.min.json"), getJson("uniques.min.json")]);

/** "Art/2DItems/Armours/Helmets/HelmetDex01.dds" → "Armours/Helmets/HelmetDex01" */
const artPath = (dds) => (typeof dds === "string" && dds.startsWith("Art/2DItems/") ? dds.slice(12).replace(/\.dds$/i, "") : null);

const index = { source: SOURCE, bases: {}, uniques: {} };
const wanted = new Set();
// A name can belong to several entries (legacy copies); prefer the released one.
const rank = { released: 0, unique_only: 1, legacy: 2 };
const sortedBases = Object.values(bases).sort((a, b) => (rank[a.release_state] ?? 9) - (rank[b.release_state] ?? 9));
for (const b of sortedBases) {
  const path = artPath(b.visual_identity?.dds_file);
  if (!path || !pobBases.has(b.name) || index.bases[b.name]) continue;
  index.bases[b.name] = path;
  wanted.add(path);
}
for (const u of Object.values(uniques).sort((a, b) => Number(a.is_alternate_art) - Number(b.is_alternate_art))) {
  const path = artPath(u.visual_identity?.dds_file);
  if (!path || !pobUniques.has(u.name) || index.uniques[u.name]) continue;
  index.uniques[u.name] = path;
  wanted.add(path);
}

// Download, a few at a time, keeping pictures already here unless FORCE=1.
const queue = [...wanted].filter((p) => force || !existsSync(join(OUT, `${p}.webp`)));
let done = 0;
const failed = [];
async function worker() {
  for (let path = queue.shift(); path; path = queue.shift()) {
    const target = join(OUT, `${path}.webp`);
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      try {
        const res = await fetch(`${SOURCE}/Art/2DItems/${path}.webp`, { headers: HEADERS });
        if (res.status === 404) break;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bytes = Buffer.from(await res.arrayBuffer());
        if (bytes.subarray(8, 12).toString("ascii") !== "WEBP") throw new Error("not a WebP file");
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, bytes);
        ok = true;
      } catch (err) {
        if (attempt === 2) console.warn(`  ${path}: ${err.message}`);
        else await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
    if (!ok) failed.push(path);
    if (++done % 200 === 0) console.log(`  ${done} downloaded`);
  }
}
console.log(
  `${wanted.size} pictures for ${Object.keys(index.bases).length} base types and ${Object.keys(index.uniques).length} uniques; ${queue.length} to download.`,
);
await Promise.all(Array.from({ length: 6 }, worker));

// Leave out names whose picture couldn't be fetched (the card simply shows no picture), and remove
// pictures nothing points at any more.
const have = (p) => existsSync(join(OUT, `${p}.webp`));
for (const group of [index.bases, index.uniques]) for (const [name, p] of Object.entries(group)) if (!have(p)) delete group[name];
const keep = new Set([...Object.values(index.bases), ...Object.values(index.uniques)].map((p) => `${p}.webp`));
const sweep = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) sweep(full);
    else if (e.name.endsWith(".webp") && !keep.has(relative(OUT, full).replaceAll("\\", "/"))) rmSync(full);
  }
};
if (existsSync(OUT)) sweep(OUT);

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "index.json"), JSON.stringify({ ...index, bases: sorted(index.bases), uniques: sorted(index.uniques) }) + "\n");

let bytes = 0;
const total = (dir) =>
  readdirSync(dir, { withFileTypes: true }).forEach((e) =>
    e.isDirectory() ? total(join(dir, e.name)) : (bytes += statSync(join(dir, e.name)).size),
  );
total(OUT);
console.log(
  `Done: ${Object.keys(index.bases).length} base types, ${Object.keys(index.uniques).length} uniques, ${(bytes / 1048576).toFixed(1)} MB.${failed.length ? ` ${failed.length} failed.` : ""}`,
);
