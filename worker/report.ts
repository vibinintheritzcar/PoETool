// Bug reports from players, posted as GitHub issues so the owner sees them without anyone signing
// in. The Worker only forwards: it keeps nothing. The token lives in a Worker secret
// (GITHUB_TOKEN: a fine-grained token with Issues read/write on this repository only).
//
// Issues are public, so the form says so, and player text goes inside fenced code blocks: that way
// it can't @mention people, embed images or links, or break the issue's layout.

export interface ReportInput {
  /** What went wrong, in the player's words. Required. */
  what: string;
  /** What they were doing when it happened. */
  doing?: string;
  /** How to reach them (e.g. a Discord name), if they want a reply. */
  contact?: string;
  /** Filled in by the app, not typed: tab, browser, league, recent errors, and anything ticked. */
  context?: Record<string, string>;
  /** Hidden field real players never fill in. */
  website?: string;
}

export interface Issue {
  title: string;
  body: string;
}

export const LIMITS = { what: 4000, doing: 2000, contact: 100, contextValue: 4000, contextKeys: 16 };

const clip = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

/** Fenced so nothing inside renders: no mentions, images, links or headings. */
function fenced(text: string): string {
  return "```text\n" + text.replace(/```/g, "ʼʼʼ") + "\n```";
}

/** Checks a report and turns it into an issue, or says what's wrong with it. */
export function toIssue(input: ReportInput): Issue | { error: string } {
  if (!input || typeof input !== "object") return { error: "bad-report" };
  if (clip(input.website, 200)) return { error: "bad-report" };
  const what = clip(input.what, LIMITS.what);
  if (what.length < 5) return { error: "too-short" };
  const doing = clip(input.doing, LIMITS.doing);
  const contact = clip(input.contact, LIMITS.contact);

  const firstLine = what.split("\n")[0].replace(/\s+/g, " ").replace(/[@#`]/g, "");
  const title = `Player report: ${firstLine.length > 70 ? `${firstLine.slice(0, 70)}…` : firstLine}`;

  const parts = ["Sent from the app's **Report a bug** form. Players don't sign in, so this was posted for them.", "", "### What went wrong", fenced(what)];
  if (doing) parts.push("", "### What they were doing", fenced(doing));
  if (contact) parts.push("", "### Contact", fenced(contact));
  const context = Object.entries(input.context ?? {})
    .filter(([k, v]) => typeof k === "string" && typeof v === "string" && v.trim())
    .slice(0, LIMITS.contextKeys);
  if (context.length) {
    parts.push("", "### Details the app added");
    for (const [k, v] of context) parts.push("", `**${k.replace(/[^\w ()/-]/g, "").slice(0, 40)}**`, fenced(v.slice(0, LIMITS.contextValue)));
  }
  return { title, body: parts.join("\n") };
}

export interface ReportEnv {
  GITHUB_TOKEN?: string;
  REPORT_REPO?: string;
  REPORT_LIMIT?: { limit(opts: { key: string }): Promise<{ success: boolean }> };
}

const UA = "Exile Companion (https://poe2.ritzcar.dev)";

/** POST /api/report: one report in, one GitHub issue out. */
export async function report(request: Request, env: ReportEnv, json: (status: number, body: unknown) => Response): Promise<Response> {
  // Only the app itself may post: a form on another site would send its own Origin.
  const origin = request.headers.get("Origin");
  if (origin !== new URL(request.url).origin) return json(403, { error: "origin" });
  if (!env.GITHUB_TOKEN) return json(503, { error: "not-set-up" });

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (env.REPORT_LIMIT && !(await env.REPORT_LIMIT.limit({ key: ip })).success) return json(429, { error: "slow-down" });

  const text = await request.text();
  if (text.length > 20_000) return json(413, { error: "too-long" });
  let input: ReportInput;
  try {
    input = JSON.parse(text) as ReportInput;
  } catch {
    return json(400, { error: "bad-report" });
  }
  const issue = toIssue(input);
  if ("error" in issue) return json(400, issue);

  const repo = env.REPORT_REPO ?? "vibinintheritzcar/PoETool";
  const post = (labels?: string[]) =>
    fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": UA,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...issue, ...(labels ? { labels } : {}) }),
    });
  let res = await post(["player-report"]);
  // A token without label rights, or a missing label, shouldn't lose the report.
  if (res.status === 422 || res.status === 403) res = await post();
  if (!res.ok) return json(502, { error: "github", detail: `GitHub ${res.status}` });
  const created = (await res.json()) as { number: number; html_url: string };
  return json(201, { number: created.number, url: created.html_url });
}
