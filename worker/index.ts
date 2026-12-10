// Exile Companion's server code. Cloudflare serves the app's files itself; only /api/* reaches
// this script (wrangler.jsonc, run_worker_first). It will grow a cached, read-only proxy for
// poe.ninja and the PoE2 wiki (docs/decisions.md). It never sees an OpenRouter key: AI calls go
// straight from the player's browser to OpenRouter.

interface Env {
  ASSETS: Fetcher;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") return json(200, { ok: true });
    if (url.pathname.startsWith("/api/")) return json(404, { error: "not-found" });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
