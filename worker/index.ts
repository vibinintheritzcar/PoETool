// Exile Companion's server code. Cloudflare serves the app's files itself; only /api/* reaches
// this script (wrangler.jsonc, run_worker_first). It never sees an OpenRouter key: AI calls go
// straight from the player's browser to OpenRouter. It stores nothing about players.
//
//   GET /api/health                  liveness check for the deploy smoke test
//   GET /api/art/<path>              a game picture from RePoE (item art, skill icons)
//   GET /api/ninja/leagues           current, last and Standard league names
//   GET /api/ninja/prices?league=    every price poe.ninja has for a league, in one list
//   GET /api/pobb/<id>               a pobb.in build's PoB code (pobb.in allows no browser calls)
//   GET /api/maxroll/planner/<id>    a maxroll planner's build, trimmed (maxroll.ts)
//   GET /api/maxroll/guide/<slug>    a maxroll guide page's title and the planners it embeds
//   GET /api/maxroll/guides          maxroll's list of PoE2 build guides, for the chat's build finder
//   POST /api/report                 a player's bug report, posted as a GitHub issue (report.ts)
// Everything else is read-only and cached at the edge. The wiki is not here: its bot protection
// blocks Workers, so the app reads a weekly snapshot instead (tools/data/build-wiki.mjs).

import { LEAGUE_TTL, leagues, PRICE_TTL, prices } from "./ninja.ts";
import { report, type ReportEnv } from "./report.ts";
import { guide, guideList, GUIDE_SLUG, GUIDES_TTL, MAXROLL_TTL, planner, PLANNER_ID } from "./maxroll.ts";

interface Env extends ReportEnv {
  ASSETS: Fetcher;
}

const ART_SOURCE = "https://repoe-fork.github.io/poe2/";
// Only WebP pictures under the game's 2D art folders: never an arbitrary URL.
const ART_PATH = /^Art\/(2DItems|2DArt)\/[A-Za-z0-9_\-/]+\.webp$/;
const ART_MAX_AGE = 60 * 60 * 24 * 30;
const POBB_TTL = 60 * 60 * 24;
const UA = "Exile Companion (https://poe2.ritzcar.dev)";

const json = (status: number, body: unknown, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

/** Answers from the edge cache, or computes, caches and answers. Errors are never cached. */
async function cached(request: Request, ctx: ExecutionContext, maxAge: number, make: () => Promise<Response>): Promise<Response> {
  const cache = caches.default;
  const key = new Request(new URL(request.url).toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = await make();
  if (res.ok) {
    const stored = new Response(res.body, res);
    stored.headers.set("Cache-Control", `public, max-age=${maxAge}`);
    ctx.waitUntil(cache.put(key, stored.clone()));
    return stored;
  }
  return res;
}

async function art(request: Request, path: string, ctx: ExecutionContext): Promise<Response> {
  if (!ART_PATH.test(path) || path.includes("..")) return json(400, { error: "path" });
  return cached(request, ctx, ART_MAX_AGE, async () => {
    const upstream = await fetch(ART_SOURCE + path, {
      headers: { "User-Agent": "Exile Companion (https://poe2.ritzcar.dev)" },
      cf: { cacheEverything: true, cacheTtl: ART_MAX_AGE },
    });
    if (!upstream.ok || !(upstream.headers.get("Content-Type") ?? "").startsWith("image/")) {
      return json(upstream.status === 404 ? 404 : 502, { error: "art" });
    }
    return new Response(upstream.body, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": `public, max-age=${ART_MAX_AGE}, immutable`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}

async function api(request: Request, url: URL, env: Env, ctx: ExecutionContext): Promise<Response> {
  const path = url.pathname;
  if (path === "/api/health") return json(200, { ok: true });
  if (path === "/api/report") return request.method === "POST" ? report(request, env, json) : json(405, { error: "method" });
  if (request.method !== "GET") return json(405, { error: "method" });
  if (path.startsWith("/api/art/")) return art(request, decodeURIComponent(path.slice("/api/art/".length)), ctx);

  try {
    const pobb = /^\/api\/pobb\/([\w-]{6,40})$/.exec(path);
    if (pobb) {
      // Only the id goes into the URL we fetch. Pastes don't change, so cache for a day.
      return await cached(request, ctx, POBB_TTL, async () => {
        const res = await fetch(`https://pobb.in/${pobb[1]}/raw`, { headers: { "User-Agent": UA } });
        if (res.status === 404) return json(404, { error: "no-build" });
        const code = (await res.text()).trim();
        if (!res.ok || !/^[\w=+/-]{20,}$/.test(code) || code.length > 2_000_000) throw new Error(`pobb.in ${res.status}`);
        return json(200, { code }, POBB_TTL);
      });
    }
    if (path === "/api/maxroll/guides") {
      return await cached(request, ctx, GUIDES_TTL, async () => json(200, await guideList(), GUIDES_TTL));
    }
    const maxroll = /^\/api\/maxroll\/(planner|guide)\/([^/]+)$/.exec(path);
    if (maxroll) {
      const [, kind, id] = maxroll;
      if (!(kind === "planner" ? PLANNER_ID : GUIDE_SLUG).test(id)) return json(400, { error: "bad-id" });
      return await cached(request, ctx, MAXROLL_TTL, async () => {
        const body = kind === "planner" ? await planner(id) : await guide(id);
        return body ? json(200, body, MAXROLL_TTL) : json(404, { error: "not-found" });
      });
    }
    if (path === "/api/ninja/leagues") {
      return await cached(request, ctx, LEAGUE_TTL, async () => json(200, await leagues(), LEAGUE_TTL));
    }
    if (path === "/api/ninja/prices") {
      // Only leagues poe.ninja lists, so a request can't make us fetch anything else.
      const league = url.searchParams.get("league") ?? "";
      const key = new URL(request.url);
      key.search = new URLSearchParams({ league, units: "2" }).toString();
      return await cached(new Request(key), ctx, PRICE_TTL, async () => {
        const known = await leagues();
        const allowed = new Set([...(known.all ?? []).map((l) => l.name), known.current, known.last, known.standard].filter(Boolean));
        if (!allowed.has(league)) return json(400, { error: "league" });
        return json(200, await prices(league), PRICE_TTL);
      });
    }
  } catch (e) {
    // The upstream's status only (e.g. "poe.ninja 503"): nothing about the player.
    return json(502, { error: "upstream", detail: e instanceof Error ? e.message : "unknown" });
  }
  return json(404, { error: "not-found" });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return api(request, url, env, ctx);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
