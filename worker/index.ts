// Exile Companion's server code. Cloudflare serves the app's files itself; only /api/* reaches
// this script (wrangler.jsonc, run_worker_first). It never sees an OpenRouter key: AI calls go
// straight from the player's browser to OpenRouter.
//
//   GET /api/health        liveness check for the deploy smoke test
//   GET /api/art/<path>    a game picture (item art, skill icons) from RePoE, cached at the edge,
//                          so players' browsers only ever talk to this site

interface Env {
  ASSETS: Fetcher;
}

const ART_SOURCE = "https://repoe-fork.github.io/poe2/";
// Only WebP pictures under the game's 2D art folders: never an arbitrary URL.
const ART_PATH = /^Art\/(2DItems|2DArt)\/[A-Za-z0-9_\-/]+\.webp$/;
const ART_MAX_AGE = 60 * 60 * 24 * 30;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

async function art(request: Request, path: string, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== "GET") return json(405, { error: "method" });
  if (!ART_PATH.test(path) || path.includes("..")) return json(400, { error: "path" });
  const cache = caches.default;
  const key = new Request(new URL(`/api/art/${path}`, request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  const upstream = await fetch(ART_SOURCE + path, {
    headers: { "User-Agent": "Exile Companion (https://poe2.ritzcar.dev)" },
    cf: { cacheEverything: true, cacheTtl: ART_MAX_AGE },
  });
  if (!upstream.ok || !(upstream.headers.get("Content-Type") ?? "").startsWith("image/")) {
    return json(upstream.status === 404 ? 404 : 502, { error: "art" });
  }
  const res = new Response(upstream.body, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": `public, max-age=${ART_MAX_AGE}, immutable`,
      "X-Content-Type-Options": "nosniff",
    },
  });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") return json(200, { ok: true });
    if (url.pathname.startsWith("/api/art/")) return art(request, decodeURIComponent(url.pathname.slice("/api/art/".length)), ctx);
    if (url.pathname.startsWith("/api/")) return json(404, { error: "not-found" });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
