// Exile Companion's server code. Cloudflare serves the app's files itself; only /api/* reaches
// this script (wrangler.jsonc, run_worker_first). It never sees an OpenRouter key: AI calls go
// straight from the player's browser to OpenRouter. It stores nothing about players.
//
//   GET /api/health                  liveness check for the deploy smoke test
//   GET /api/art/<path>              a game picture from RePoE (item art, skill icons)
//   GET /api/ninja/leagues           current, last and Standard league names
//   GET /api/ninja/prices?league=    every price poe.ninja has for a league, in one list
//   GET /api/wiki/search?q=          PoE2 wiki search
//   GET /api/wiki/page?title=        a wiki page's plain text
// Everything is read-only and cached at the edge.

import { LEAGUE_TTL, leagues, PRICE_TTL, prices } from "./ninja.ts";
import { page, search, WIKI_TTL } from "./wiki.ts";

interface Env {
  ASSETS: Fetcher;
}

const ART_SOURCE = "https://repoe-fork.github.io/poe2/";
// Only WebP pictures under the game's 2D art folders: never an arbitrary URL.
const ART_PATH = /^Art\/(2DItems|2DArt)\/[A-Za-z0-9_\-/]+\.webp$/;
const ART_MAX_AGE = 60 * 60 * 24 * 30;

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

async function api(request: Request, url: URL, ctx: ExecutionContext): Promise<Response> {
  const path = url.pathname;
  if (path === "/api/health") return json(200, { ok: true });
  if (request.method !== "GET") return json(405, { error: "method" });
  if (path.startsWith("/api/art/")) return art(request, decodeURIComponent(path.slice("/api/art/".length)), ctx);

  try {
    if (path === "/api/ninja/leagues") {
      return await cached(request, ctx, LEAGUE_TTL, async () => json(200, await leagues(), LEAGUE_TTL));
    }
    if (path === "/api/ninja/prices") {
      // Only leagues poe.ninja lists, so a request can't make us fetch anything else.
      const league = url.searchParams.get("league") ?? "";
      const known = await leagues();
      if (![known.current, known.last, known.standard].includes(league)) return json(400, { error: "league" });
      return await cached(request, ctx, PRICE_TTL, async () => json(200, await prices(league), PRICE_TTL));
    }
    if (path === "/api/wiki/search") {
      const q = (url.searchParams.get("q") ?? "").trim();
      if (!q || q.length > 200) return json(400, { error: "query" });
      return await cached(request, ctx, WIKI_TTL, async () => json(200, { results: await search(q) }, WIKI_TTL));
    }
    if (path === "/api/wiki/page") {
      const title = (url.searchParams.get("title") ?? "").trim();
      if (!title || title.length > 200) return json(400, { error: "title" });
      return await cached(request, ctx, WIKI_TTL, async () => {
        const p = await page(title);
        return p ? json(200, p, WIKI_TTL) : json(404, { error: "no-page" });
      });
    }
  } catch (e) {
    // The upstream's status only (e.g. "wiki 403"): nothing about the player.
    return json(502, { error: "upstream", detail: e instanceof Error ? e.message : "unknown" });
  }
  return json(404, { error: "not-found" });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return api(request, url, ctx);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
