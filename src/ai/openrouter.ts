// The player's own OpenRouter connection. The key never leaves this browser except to call
// OpenRouter: the site's Worker never sees it.
//
// Connect uses OpenRouter's OAuth PKCE flow: the player signs in on openrouter.ai, which creates
// a key with a spend limit they choose and sends them back here with a one-time code.

const API = "https://openrouter.ai/api/v1";
const KEY = "ec.ai.key";
const PKCE = "ec.ai.pkce";
const MODEL = "ec.ai.model";

/** Cheap paid default, can call tools and read screenshots. */
export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1017";

/** Free default for $0 OpenRouter accounts, supports tools and images. */
export const FREE_DEFAULT_MODEL = "meta/muse-ember-1.1:free";

export class AiError extends Error {}
export class CreditError extends AiError {}
/** Free models only is on and the chosen model isn't free (or can't be shown to be): nothing was sent. */
export class FreeOnlyError extends CreditError {}

// ---- Key ----

export function getKey(): string | null {
  return sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
}

/** Remembered on this device (localStorage) or only until the tab closes (sessionStorage). */
export function saveKey(key: string, remember: boolean) {
  forgetKey();
  (remember ? localStorage : sessionStorage).setItem(KEY, key);
  window.dispatchEvent(new Event("ec-ai-key"));
}

export function forgetKey() {
  sessionStorage.removeItem(KEY);
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event("ec-ai-key"));
}

// ---- Free models only ----
// OpenRouter only accepts a positive key limit: 0 counts as invalid and falls back to NO limit. So
// "Free models only" asks for the smallest cap it allows (1 cent) and the app offers free models only.
const FREE_ONLY = "ec.ai.freeOnly";
export const FREE_ONLY_CAP = 0.01;
export const isFreeOnly = () => localStorage.getItem(FREE_ONLY) === "1";
export function setFreeOnly(on: boolean) {
  if (on) localStorage.setItem(FREE_ONLY, "1");
  else localStorage.removeItem(FREE_ONLY);
}
/** What players are told about free-model allowances (OpenRouter's limits page, 2026-12). */
export const FREE_ALLOWANCE =
  "Free models allow 50 messages a day. A one-time $10 deposit on OpenRouter raises that to 1,000 a day, for good: the $10 never has to be spent and you never deposit again.";

export const looksLikeKey = (s: string) => /^sk-or-[A-Za-z0-9-]{20,}$/.test(s.trim());

// ---- Connect (OAuth PKCE) ----

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const callbackUrl = () => `${window.location.origin}/`;

/** `limitUsd` 0 means free models only (a 1-cent cap, see FREE_ONLY_CAP). */
export async function startConnect(limitUsd: number, remember: boolean) {
  setFreeOnly(limitUsd === 0);
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state, remember, back: window.location.hash }));
  const url = new URL("https://openrouter.ai/auth");
  url.searchParams.set("callback_url", callbackUrl());
  url.searchParams.set("code_challenge", base64url(digest));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("key_label", "Exile Companion");
  url.searchParams.set("limit", String(limitUsd === 0 ? FREE_ONLY_CAP : limitUsd));
  url.searchParams.set("state", state);
  window.location.assign(url.href);
}

/** On load: if OpenRouter just sent the player back with ?code=…, swap it for a key. */
export async function finishConnectIfReturning(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (!code) return;
  const raw = sessionStorage.getItem(PKCE);
  sessionStorage.removeItem(PKCE);
  const saved = raw ? (JSON.parse(raw) as { verifier: string; state: string; remember: boolean; back: string }) : undefined;
  // Take the code out of the address bar whatever happens.
  window.history.replaceState(null, "", `${window.location.pathname}${saved?.back ?? ""}`);
  if (!saved) throw new AiError("That connection was already finished or expired. Connect again.");
  if (saved.state !== params.get("state")) throw new AiError("That connection didn't start on this page. Connect again.");
  const res = await fetch(`${API}/auth/keys`, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: saved.verifier, code_challenge_method: "S256" }),
  });
  if (!res.ok) throw new AiError(res.status === 403 ? "The connection expired. Connect again." : `OpenRouter answered ${res.status}. Connect again.`);
  const { key } = (await res.json()) as { key?: string };
  if (!key) throw new AiError("OpenRouter didn't send a key back. Connect again.");
  saveKey(key, saved.remember);
}

// ---- Models ----

export interface ModelInfo {
  id: string;
  name: string;
  /** US dollars per million tokens. */
  inPrice: number;
  outPrice: number;
  images: boolean;
  /** True when both prompt and completion pricing are $0. */
  free?: boolean;
  /** True when $0 without the permanent `:free` suffix (usually a strong limited-time promo/preview model). */
  limitedFree?: boolean;
}

/** Curated priority patterns for the 3 selector tiers (matched against lowercase model id). */
const FREE_PICKS = ["muse", "minimax", "glm", "deepseek", "gemma", "nemotron", "qwen", "gemini", "llama"];
const PAID_PICKS = [
  "deepseek-v4.1-flash-1017",
  "muse-spark-1.3-contributor",
  "muse-spark-1.2-contributor",
  "hy4-flash",
  "glm-5.3-flash",
  "minimax-m3.1-flash",
  "deepseek-v4.1-flash",
  "muse-ember",
  "glm-5.3-flashx",
  "deepseek-v4-pro",
  "deepseek-pro",
  "tencent/hy4",
  "minimax-m4",
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "muse-spark-1.3",
  "glm-5.4",
  "qwen",
];
const PREMIUM_PICKS = ["claude-sonnet-5", "claude-opus-5", "claude-sonnet-4", "claude-opus-4", "gpt-5", "gemini-3-pro", "muse-wonder"];

const isVariantNoise = (id: string) =>
  id.startsWith("~") || id.endsWith(":batch") || id.endsWith(":tee") || id.endsWith(":exacto") || id.startsWith("openrouter/");

const pickRank = (id: string, picks: string[]): number => {
  const low = id.toLowerCase();
  const idx = picks.findIndex((p) => low.includes(p));
  return idx === -1 ? 999 : idx;
};

/**
 * Curates OpenRouter's full list into a short, scannable menu:
 * - up to 5 free & limited-time free models
 * - up to 16 fast/value paid models
 * - up to 2 premium models (labelled as costing more)
 */
export function groupModels(list: ModelInfo[]): { free: ModelInfo[]; paid: ModelInfo[]; premium: ModelInfo[] } {
  const clean = list.filter((m) => !isVariantNoise(m.id));
  const isFree = (m: ModelInfo) => Boolean(m.free || (m.inPrice === 0 && m.outPrice === 0));

  const free = clean
    .filter(isFree)
    .sort(
      (a, b) =>
        Number(Boolean(b.limitedFree)) - Number(Boolean(a.limitedFree)) ||
        Number(b.images) - Number(a.images) ||
        pickRank(a.id, FREE_PICKS) - pickRank(b.id, FREE_PICKS) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 5);

  const nonFree = clean.filter((m) => !isFree(m));

  const premium = nonFree
    .filter((m) => pickRank(m.id, PREMIUM_PICKS) < 999 && m.inPrice >= 1.5)
    .sort((a, b) => pickRank(a.id, PREMIUM_PICKS) - pickRank(b.id, PREMIUM_PICKS) || a.inPrice - b.inPrice)
    .slice(0, 2);
  const premiumIds = new Set(premium.map((m) => m.id));

  const paid = nonFree
    .filter((m) => !premiumIds.has(m.id) && (pickRank(m.id, PAID_PICKS) < 999 || (m.images && m.inPrice <= 1.5)))
    .sort((a, b) => {
      const ra = pickRank(a.id, PAID_PICKS);
      const rb = pickRank(b.id, PAID_PICKS);
      if (ra !== rb) return ra - rb;
      return a.inPrice + a.outPrice / 4 - (b.inPrice + b.outPrice / 4);
    })
    .slice(0, 16);

  return { free, paid, premium };
}

let models: Promise<ModelInfo[]> | undefined;
let modelsAt = 0;

/**
 * Models that can use tools: includes free, limited-time free ($0) and paid models. Kept for the
 * page's life unless `maxAgeMs` asks for a fresher list (prices change: a free promotion ends).
 */
export function loadModels(maxAgeMs = Infinity): Promise<ModelInfo[]> {
  if (models && Date.now() - modelsAt > maxAgeMs) models = undefined;
  if (!models) modelsAt = Date.now();
  models ??= fetch(`${API}/models`)
    .then((r) => r.json())
    .then((d: { data: { id: string; name: string; pricing?: { prompt?: string; completion?: string }; supported_parameters?: string[]; architecture?: { input_modalities?: string[] } }[] }) =>
      d.data
        .filter((m) => m.supported_parameters?.includes("tools") && !isVariantNoise(m.id))
        .map((m) => {
          const inPrice = Number(m.pricing?.prompt ?? 0) * 1e6;
          const outPrice = Number(m.pricing?.completion ?? 0) * 1e6;
          const isZero = inPrice === 0 && outPrice === 0;
          const hasFreeTag = m.id.endsWith(":free");
          return {
            id: m.id,
            name: m.name,
            inPrice,
            outPrice,
            images: m.architecture?.input_modalities?.includes("image") ?? false,
            free: isZero || hasFreeTag,
            limitedFree: isZero && !hasFreeTag,
          };
        })
        .filter((m) => Number.isFinite(m.inPrice) && Number.isFinite(m.outPrice) && m.inPrice >= 0 && m.outPrice >= 0),
    )
    .catch((e) => {
      models = undefined;
      throw e;
    });
  return models;
}

/** Can this model read pictures? Unknown (models not loaded, or not in the list) counts as yes. */
export function readsImages(models: ModelInfo[] | undefined, id: string): boolean {
  const m = models?.find((x) => x.id === id);
  return m ? m.images : true;
}

export const getModel = () => {
  try {
    return localStorage.getItem(MODEL) ?? DEFAULT_MODEL;
  } catch {
    return DEFAULT_MODEL;
  }
};

export const setModel = (id: string) => {
  try {
    localStorage.setItem(MODEL, id);
  } catch {
    // Ignore storage errors in private mode / tests.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event("ec-ai-model"));
};

/** Selects the best available free tool-capable model (falling back to FREE_DEFAULT_MODEL). */
export async function pickFreeModel(): Promise<string> {
  try {
    const list = await loadModels(PRICE_CHECK_AGE);
    // Priced at $0 right now first: a `:free` name whose price changed would fail the free-only check.
    const free = groupModels(list).free;
    const best = (free.find(costsNothing) ?? free[0])?.id ?? FREE_DEFAULT_MODEL;
    setModel(best);
    return best;
  } catch {
    setModel(FREE_DEFAULT_MODEL);
    return FREE_DEFAULT_MODEL;
  }
}

// ---- Free-only guard ----

/** How old the price list may be when free-only checks a request. */
const PRICE_CHECK_AGE = 5 * 60 * 1000;

/** $0 for both prompt and answer, by the price OpenRouter lists now (a `:free` name alone isn't enough). */
export const costsNothing = (m: ModelInfo | undefined) => !!m && m.inPrice === 0 && m.outPrice === 0;

/**
 * With "Free models only" on, every request is checked here before it goes out: the model must be
 * in OpenRouter's current list at $0. Unknown model, unknown price or no list: nothing is sent.
 */
export async function checkFreeOnly(model: string, list: () => Promise<ModelInfo[]> = () => loadModels(PRICE_CHECK_AGE)): Promise<void> {
  if (!isFreeOnly()) return;
  let found: ModelInfo | undefined;
  try {
    found = (await list()).find((m) => m.id === model);
  } catch {
    throw new FreeOnlyError("Free models only is on, and OpenRouter's price list couldn't be checked, so nothing was sent. Try again in a moment.");
  }
  if (!costsNothing(found)) {
    throw new FreeOnlyError(
      found
        ? `Free models only is on, and ${found.name} isn't free right now, so nothing was sent. Switch to a free model.`
        : `Free models only is on, and ${model} isn't a free model OpenRouter lists right now, so nothing was sent. Switch to a free model.`,
    );
  }
}

// ---- Chat ----

export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type Message =
  | { role: "system"; content: string }
  | { role: "user"; content: string | ContentPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolSpec {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface Completion {
  message: Extract<Message, { role: "assistant" }>;
  /** US dollars, when OpenRouter reports it. */
  cost?: number;
}

export async function complete(messages: Message[], opts: { tools?: ToolSpec[]; json?: boolean; signal?: AbortSignal } = {}): Promise<Completion> {
  const key = getKey();
  if (!key) throw new AiError("Connect your OpenRouter account first.");
  const model = getModel();
  await checkFreeOnly(model);
  const res = await fetch(`${API}/chat/completions`, {
    method: "POST",
    redirect: "error",
    signal: opts.signal,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": callbackUrl(),
      "X-Title": "Exile Companion",
    },
    body: JSON.stringify({
      model,
      messages,
      tools: opts.tools?.length ? opts.tools : undefined,
      response_format: opts.json ? { type: "json_object" } : undefined,
      // Reasoning models spend part of max_tokens thinking: at 1500 a free model could think the whole
      // allowance away and answer nothing (finish_reason "length"). JSON answers need little thought.
      reasoning: opts.json ? { effort: "low" } : undefined,
      usage: { include: true },
      max_tokens: 4000,
    }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (res.status === 401) throw new AiError("OpenRouter didn't accept your key. Connect again.");
    if (res.status === 402) throw new CreditError("Out of OpenRouter credit (or $0 balance). Switch to a free model or top up on openrouter.ai.");
    if (res.status === 429)
      throw new AiError(
        getModel().endsWith(":free") || /free|per.?day|daily/i.test(body.error?.message ?? "")
          ? `OpenRouter's free limit was reached. Wait a minute, or if you've sent a lot today, try again tomorrow. ${FREE_ALLOWANCE}`
          : "OpenRouter says slow down. Try again in a moment.",
      );
    throw new AiError(body.error?.message ? `OpenRouter: ${body.error.message}` : `OpenRouter answered ${res.status}.`);
  }
  const data = (await res.json()) as { choices?: { message: Completion["message"] }[]; usage?: { cost?: number }; error?: { message?: string } };
  const message = data.choices?.[0]?.message;
  if (!message) throw new AiError(data.error?.message ? `OpenRouter: ${data.error.message}` : "The model sent an empty answer. Try again.");
  return { message: { role: "assistant", content: message.content ?? null, tool_calls: message.tool_calls?.length ? message.tool_calls : undefined }, cost: data.usage?.cost };
}
