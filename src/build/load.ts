// Gets a build from what a player pastes (a PoB code or a pobb.in link), and loads the passive tree.
import type { Tree } from "./compare.ts";
import { decodePobCode, parseBuild, pobbId, PobError, type Build } from "./pob.ts";

/** A PoB code from a pasted code or pobb.in link (fetched through our Worker: pobb.in allows no browser calls). */
export async function codeFromPaste(text: string): Promise<{ code: string; source?: string }> {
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

let tree: Promise<{ version: string; nodes: Tree }> | undefined;
export function loadTree() {
  tree ??= fetch("/data/tree.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(`tree ${r.status}`))));
  tree.catch(() => (tree = undefined));
  return tree;
}
