// Sends a player's bug report to the Worker (/api/report), which posts it as a GitHub issue.
// The app adds what helps fix the bug (tab, browser, league, recent errors) and nothing private
// unless the player ticks it: the character and the last item are opt-in. Never the AI key.
import { getModel, getKey } from "../ai/openrouter.ts";
import { describe, getCharacter, isEmpty } from "../character/store.ts";
import { getSelectedLeague } from "../data/prices.ts";

// The commit the site was built from (vite.config.ts), so a report says which version broke.
declare const __BUILD__: string | undefined;

const MAX_ERRORS = 5;
const errors: string[] = [];
let lastItem: string | undefined;

/** Keeps the last few uncaught errors, so a report can say what broke. */
export function watchErrors() {
  const keep = (msg: string) => {
    errors.push(`${new Date().toISOString().slice(11, 19)} ${msg}`.slice(0, 400));
    if (errors.length > MAX_ERRORS) errors.shift();
  };
  window.addEventListener("error", (e) => keep(`${e.message} (${(e.filename ?? "").split("/").pop()}:${e.lineno})`));
  window.addEventListener("unhandledrejection", (e) => keep(`Unhandled: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`));
}

/** The Loot tab tells us what was last pasted, so a player can attach it to a report. */
export function noteLastItem(text: string) {
  lastItem = text.trim() ? text.trim().slice(0, 3000) : undefined;
}

export const hasLastItem = () => !!lastItem;
export const hasCharacter = () => !isEmpty(getCharacter());

export interface ReportForm {
  what: string;
  doing: string;
  contact: string;
  includeCharacter: boolean;
  includeItem: boolean;
  /** Honeypot: stays empty for people. */
  website: string;
}

export function reportContext(form: Pick<ReportForm, "includeCharacter" | "includeItem">, where: "web" | "overlay"): Record<string, string> {
  const hash = window.location.hash.replace(/sync=[^&]*/, "sync=…");
  const context: Record<string, string> = {
    Where: where === "overlay" ? "Desktop overlay window" : "Web app",
    Page: hash || "#/",
    Browser: navigator.userAgent,
    Screen: `${window.innerWidth}×${window.innerHeight} at ${window.devicePixelRatio}x`,
    League: getSelectedLeague() ?? "default",
    AI: getKey() ? `connected, model ${getModel()}` : "not connected",
    Build: typeof __BUILD__ === "string" ? __BUILD__ : "dev",
  };
  if (errors.length) context["Recent errors"] = errors.join("\n");
  if (form.includeCharacter && hasCharacter()) context.Character = describe(getCharacter());
  if (form.includeItem && lastItem) context["Last item"] = lastItem;
  return context;
}

export type SendResult = { ok: true; number: number; url: string } | { ok: false; message: string };

export async function sendReport(form: ReportForm, where: "web" | "overlay"): Promise<SendResult> {
  try {
    const res = await fetch("/api/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        what: form.what,
        doing: form.doing,
        contact: form.contact,
        website: form.website,
        context: reportContext(form, where),
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { number?: number; url?: string; error?: string };
    if (res.ok && body.number && body.url) return { ok: true, number: body.number, url: body.url };
    const message =
      body.error === "too-short"
        ? "Say a little more about what went wrong."
        : body.error === "slow-down"
          ? "That's a few reports in a row. Wait a minute and send it again."
          : body.error === "not-set-up"
            ? "Bug reports aren't switched on yet. Tell the guild officer who runs the site."
            : "The report didn't go through. Try again in a moment.";
    return { ok: false, message };
  } catch {
    return { ok: false, message: "No connection. Check your internet and try again." };
  }
}
