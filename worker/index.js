// POETool's only server code: the no-account feedback form (D42). Everything else is static assets,
// served by Cloudflare before this script runs (wrangler.jsonc sends only /api/* here).
//
// POST /api/feedback files the report as an issue on the GitHub repository, using GITHUB_TOKEN, a
// fine-grained token that can only create issues on that repository (docs/deploy.md). Without the
// token the form answers 503 and the page points players at the GitHub links instead.
// Nothing is stored here: no IP addresses, no cookies. The rate limit counts per address in memory.

const KINDS = {
  "wrong-number": { title: "A number looks wrong", label: "wrong number" },
  missing: { title: "Something's missing", label: "missing" },
  adjust: { title: "Confusing, or needs adjusting", label: "adjust" },
};
const MAX_BODY = 32_000;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });

/** Stops "@name" in a report from notifying a GitHub user, and HTML from rendering. */
const tame = (text) => text.replace(/@(?=[\w-])/g, "@​").replace(/</g, "&lt;");
const clean = (value, max) => (typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim().slice(0, max) : "");

async function feedback(request, env) {
  if (request.method !== "POST") return json(405, { error: "method" });
  const url = new URL(request.url);
  // Only the site's own page may post (same origin), never another site's form.
  if (request.headers.get("Origin") !== url.origin) return json(403, { error: "origin" });
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) return json(415, { error: "type" });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json(413, { error: "size" });

  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return json(400, { error: "json" });
  }
  // A hidden field people never see; bots fill it in. Pretend it worked.
  if (clean(input.website, 200)) return json(200, { ok: true });

  const kind = KINDS[input.kind];
  const message = clean(input.message, 4000);
  const page = clean(input.page, 60) || "Not sure";
  const version = clean(input.version, 160);
  const code = clean(input.code, 24_000);
  if (!kind || message.length < 10) return json(400, { error: "fields" });
  if (code && !/^[A-Za-z0-9_\-+/=]+$/.test(code)) return json(400, { error: "code" });

  if (env.FEEDBACK_LIMIT) {
    const { success } = await env.FEEDBACK_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
    if (!success) return json(429, { error: "busy" });
  }
  if (!env.GITHUB_TOKEN || !env.FEEDBACK_REPO) return json(503, { error: "not-configured" });

  const firstLine = message.split("\n", 1)[0];
  const title = `${kind.title}: ${firstLine.length > 70 ? `${firstLine.slice(0, 67)}…` : firstLine}`;
  const body = [
    `**Page:** ${tame(page)}`,
    `**Version:** ${tame(version || "not given")}`,
    `**Sent from:** ${url.host} (the no-account form)`,
    "",
    tame(message),
    ...(code ? ["", "<details><summary>Build code</summary>", "", "```", code, "```", "", "</details>"] : []),
  ].join("\n");

  const res = await fetch(`https://api.github.com/repos/${env.FEEDBACK_REPO}/issues`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "POETool feedback form",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title: tame(title), body, labels: [kind.label] }),
  });
  if (!res.ok) {
    console.log(`GitHub answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return json(502, { error: "github" });
  }
  const issue = await res.json();
  return json(200, { ok: true, url: issue.html_url });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/feedback") return feedback(request, env);
    if (pathname.startsWith("/api/")) return json(404, { error: "not-found" });
    return env.ASSETS.fetch(request);
  },
};
