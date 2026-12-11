// Maxroll build guides, for players who link one (D12). Maxroll guide pages embed "planners"; a
// planner's data is public JSON that maxroll's own pages load. We fetch only the planner or guide
// the player linked (only its id or slug goes into the URL), trim it, and cache it for a day.
// The app turns a planner into a PoB code (src/build/maxroll.ts).

const UA = { "User-Agent": "Exile Companion (https://poe2.ritzcar.dev)" };
export const MAXROLL_TTL = 60 * 60 * 24;
export const GUIDES_TTL = 60 * 60 * 6;
export const PLANNER_ID = /^[a-z0-9]{6,12}$/i;
export const GUIDE_SLUG = /^[a-z0-9][a-z0-9-]{2,100}$/;

interface Gem {
  id: string;
  level?: number;
  quality?: number;
}
interface RawProfile {
  name?: string;
  class?: string;
  ascendancy?: string;
  level?: number;
  passives?: { active?: number; variants?: { name?: string; history?: unknown[]; attributes?: Record<string, unknown> }[] };
  skills?: { steps?: { name?: string; skills?: { gems?: Gem[] }[] }[] };
}

export type PassiveOp = number | { add: number[] } | { remove: number[] } | { id: number; set: number };

const ids = (v: unknown) => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n > 0).slice(0, 200) : []);

function passiveOp(v: unknown): PassiveOp | undefined {
  if (Number.isInteger(v) && (v as number) > 0) return v as number;
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  if (Array.isArray(o.add)) return { add: ids(o.add) };
  if (Array.isArray(o.remove)) return { remove: ids(o.remove) };
  if (Number.isInteger(o.id) && Number.isInteger(o.set)) return { id: o.id as number, set: o.set as number };
  return undefined;
}

export interface Planner {
  id: string;
  name: string;
  /** Maxroll's 1-5 ratings: complexity, gearing, clearspeed, bossing, defence. Unrated guides have all 0s: dropped. */
  rating?: Record<string, number>;
  profiles: {
    name: string;
    ascendancy?: string;
    level?: number;
    /** The guide's passive changes in order: a node id (take it), {add}, {remove}, or {id, set} (a weapon set). */
    passives: PassiveOp[];
    /** Attribute nodes' picks: node id -> 0 Strength, 1 Dexterity, 2 Intelligence. */
    attributes?: Record<string, number>;
    /**
     * When the profile has more than one passive tree ("Thrillsteel Endgame" | "Constricting Command
     * Endgame"): each, in maxroll's order. `passives` and `attributes` above are the active one's.
     */
    variants?: { name: string; passives: PassiveOp[]; attributes: Record<string, number> }[];
    /** Index into variants of the tree the planner opens on. */
    active?: number;
    steps: { name: string; groups: { id: string; level: number; quality: number }[][] }[];
  }[];
}

export async function planner(id: string): Promise<Planner | undefined> {
  const res = await fetch(`https://planners.maxroll.gg/profiles/poe2/${id}`, { headers: UA });
  if (res.status === 404) return undefined;
  if (!res.ok || !(res.headers.get("Content-Type") ?? "").includes("json")) throw new Error(`maxroll ${res.status}`);
  const raw = (await res.json()) as { id: string; name?: string; data?: string };
  const data = JSON.parse(raw.data ?? "{}") as { profiles?: RawProfile[]; buildRating?: { ratings?: Record<string, unknown> } };
  const rating = Object.fromEntries(
    Object.entries(data.buildRating?.ratings ?? {})
      .filter(([k, v]) => /^[a-z]{3,20}$/.test(k) && typeof v === "number" && v >= 1 && v <= 10)
      .slice(0, 8),
  ) as Record<string, number>;
  const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : undefined);
  return {
    id: raw.id,
    name: String(raw.name ?? "Maxroll build").slice(0, 120),
    ...(Object.keys(rating).length ? { rating } : {}),
    profiles: (data.profiles ?? []).slice(0, 12).map((p) => {
      const variants = (p.passives?.variants ?? []).slice(0, 8).map((v, i) => ({
        name: String(v?.name ?? `Tree ${i + 1}`).replace(/\s+/g, " ").trim().slice(0, 60) || `Tree ${i + 1}`,
        passives: (v?.history ?? []).slice(0, 600).map(passiveOp).filter((o): o is PassiveOp => o !== undefined),
        attributes: Object.fromEntries(
          Object.entries(v?.attributes ?? {})
            .filter(([k, a]) => /^\d+$/.test(k) && (a === 0 || a === 1 || a === 2))
            .slice(0, 100),
        ) as Record<string, number>,
      }));
      const active = Math.min(Math.max(Math.trunc(num(p.passives?.active) ?? 0), 0), Math.max(variants.length - 1, 0));
      const variant = variants[active];
      return {
        name: String(p.name ?? "Build").replace(/\s+/g, " ").trim().slice(0, 60),
        ascendancy: typeof p.ascendancy === "string" ? p.ascendancy.slice(0, 40) : undefined,
        level: num(p.level),
        passives: variant?.passives ?? [],
        attributes: variant?.attributes ?? {},
        ...(variants.length > 1 ? { variants, active } : {}),
        steps: (p.skills?.steps ?? []).slice(0, 12).map((s) => ({
          name: String(s.name ?? "").slice(0, 60),
          groups: (s.skills ?? []).slice(0, 20).map((g) =>
            (g.gems ?? [])
              .filter((x) => typeof x.id === "string")
              .slice(0, 8)
              .map((x) => ({ id: x.id.slice(0, 120), level: num(x.level) ?? 1, quality: num(x.quality) ?? 0 })),
          ),
        })),
      };
    }),
  };
}

/** A maxroll guide page's title and the planners it embeds, in page order. */
export async function guide(slug: string): Promise<{ title: string; planners: string[] } | undefined> {
  const res = await fetch(`https://maxroll.gg/poe2/build-guides/${slug}`, { headers: UA });
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`maxroll ${res.status}`);
  const html = await res.text();
  const planners = [...new Set([...html.matchAll(/maxroll\.gg\/poe2\/planner\/([a-z0-9]{6,12})/gi)].map((m) => m[1]))].slice(0, 10);
  const title = (/<meta property="og:title" content="([^"]{1,200})"/.exec(html)?.[1] ?? /<title>([^<]{1,200})<\/title>/.exec(html)?.[1] ?? slug)
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s*[-|–]\s*Maxroll.*$/i, "")
    .trim();
  return { title, planners };
}

export interface GuideListing {
  slug: string;
  title: string;
  /** From the row's ascendancy picture: "titan" -> "Titan". */
  ascendancy?: string;
  /** "Conquerors of Wraeclast 1.0" or "0.5.5 The Forbidden Rites". */
  patch?: string;
  /** "Leveling", "League Starter"… */
  tags: string[];
  updated?: string;
}

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** "0.5.5 The Forbidden Rites", "Conquerors of Wraeclast 1.0": a patch label, not a tag. */
const isPatch = (s: string) => /\b\d+\.\d+(\.\d+)?\b/.test(s);

/** Maxroll's list of PoE2 build guides (one table row per guide). */
export async function guideList(): Promise<GuideListing[]> {
  const res = await fetch("https://maxroll.gg/poe2/build-guides/", { headers: UA });
  if (!res.ok) throw new Error(`maxroll ${res.status}`);
  const html = await res.text();
  const out: GuideListing[] = [];
  const seen = new Set<string>();
  for (const row of html.split('<div role="row"').slice(1)) {
    const link = /href="\/poe2\/build-guides\/([a-z0-9][a-z0-9-]{2,100})"\s+aria-label="([^"]{1,200})"/.exec(row);
    if (!link || seen.has(link[1])) continue;
    seen.add(link[1]);
    const cells = row.split('role="cell"').slice(1).map((c) => c.slice(c.indexOf(">") + 1));
    const asc = /images\/poe2\/ascendancy\/([a-z-]+)\.webp/.exec(row)?.[1];
    // Third cell: the patch, then tags, each in its own <span>.
    const spans = [...(cells[2] ?? "").matchAll(/<span[^>]*>([^<]{1,80})<\/span>/g)].map((m) => text(m[1])).filter(Boolean);
    out.push({
      slug: link[1],
      title: text(link[2]).slice(0, 160),
      ascendancy: asc ? asc.split("-").map((w) => (w === "of" ? w : w[0].toUpperCase() + w.slice(1))).join(" ") : undefined,
      patch: spans.find(isPatch),
      tags: spans.filter((s) => !isPatch(s)).slice(0, 6),
      updated: text((cells[3] ?? "").split("</div>")[0]).replace(/^Updated\s*/, "").slice(0, 40) || undefined,
    });
    if (out.length >= 200) break;
  }
  return out;
}
