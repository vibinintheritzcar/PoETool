// Gets a build from what a player pastes (a PoB code or a pobb.in link), and loads the passive tree.
import type { Tree } from "./compare.ts";
import { codeFromMaxroll, maxrollLink } from "./maxroll.ts";
import { codeFromPlannerFiles, type TreeIds } from "./planner.ts";
import { readZip } from "./zip.ts";
import { decodePobCode, parseBuild, pobbId, PobError, type Build } from "./pob.ts";

/** A PoB code from a pasted code or pobb.in link (fetched through our Worker: pobb.in allows no browser calls). */
export async function codeFromPaste(text: string): Promise<{ code: string; source?: string }> {
  const maxroll = maxrollLink(text);
  if (maxroll) return codeFromMaxroll(maxroll, { tree: () => loadTree(), gemNames });
  const id = pobbId(text);
  if (!id) return { code: text.trim() };
  const res = await fetch(`/api/pobb/${id}`);
  if (res.status === 404) throw new PobError("pobb.in has no build at that link.");
  if (!res.ok) throw new PobError("pobb.in didn't answer. On pobb.in, use Copy and paste the code here instead.");
  const { code } = (await res.json()) as { code: string };
  return { code, source: `https://pobb.in/${id}` };
}

const builds = new Map<string, Promise<Build>>();
/** Decodes and reads a PoB code (remembered, so switching tabs is instant). */
export function buildFromCode(code: string): Promise<Build> {
  let b = builds.get(code);
  if (!b) {
    b = decodePobCode(code).then(parseBuild);
    b.catch(() => builds.delete(code));
    builds.set(code, b);
  }
  return b;
}

type TreeFile = { version: string; versions?: string[]; nodes: Tree };
const trees = new Map<string, Promise<TreeFile>>();
function fetchTree(file: string): Promise<TreeFile> {
  let p = trees.get(file);
  if (!p) {
    p = fetch(`/data/${file}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`tree ${r.status}`))));
    trees.set(file, p);
    p.catch(() => trees.delete(file));
  }
  return p;
}

/**
 * The passive tree: the newest patch's (tree.json), or an older one the data still carries
 * (tree-0_5.json) when `version` names it. An unknown version gives the newest.
 */
export async function loadTree(version?: string): Promise<TreeFile> {
  const newest = await fetchTree("tree.json");
  if (!version || version === newest.version || !newest.versions?.includes(version)) return newest;
  return fetchTree(`tree-${version}.json`);
}

type GemIds = { ids: Record<string, string>; utility?: string[] };
let gemIdsP: Promise<GemIds> | undefined;
/** The game's gem ids -> gem names, and which gems are buffs or auras (public/data/gem-ids.json), for maxroll planners. */
function gemNames(): Promise<GemIds> {
  gemIdsP ??= fetch("/data/gem-ids.json")
    .then((r) => (r.ok ? (r.json() as Promise<GemIds>) : Promise.reject(new Error(`gem-ids ${r.status}`))))
    .catch((e) => {
      gemIdsP = undefined;
      throw e;
    });
  return gemIdsP;
}

let treeIdsP: Promise<TreeIds> | undefined;
/** The game's passive names -> tree numbers (public/data/tree-ids.json), for build planner files. */
export function treeIds(): Promise<TreeIds> {
  treeIdsP ??= fetch("/data/tree-ids.json")
    .then((r) => (r.ok ? (r.json() as Promise<TreeIds>) : Promise.reject(new Error(`tree-ids ${r.status}`))))
    .catch((e) => {
      treeIdsP = undefined;
      throw e;
    });
  return treeIdsP;
}

/** A PoB code from the game's build planner files (.build), or a zip of them, that the player dropped or picked (D20). */
export async function codeFromFiles(files: File[]): Promise<{ code: string; source: string; title: string; unknown: number }> {
  const texts: { name: string; text: string }[] = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name) || f.type === "application/zip" || f.type === "application/x-zip-compressed") {
      let entries;
      try {
        entries = await readZip(await f.arrayBuffer(), (n) => /\.build$/i.test(n));
      } catch {
        throw new PobError(`${f.name} isn't a zip that can be opened.`);
      }
      texts.push(...entries);
    } else if (f.size < 2_000_000) texts.push({ name: f.name, text: await f.text() });
  }
  return codeFromPlannerFiles(texts, { ids: treeIds, tree: () => loadTree(), gemNames });
}
