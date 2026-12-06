// Bring-your-own-key AI settings and transport, on OpenRouter (D16, D20).
import { useSyncExternalStore } from "react";

const API = "https://openrouter.ai/api/v1";
const STORE_KEY = "poetool.ai.v1";
/** The player's key, in this tab's sessionStorage: it survives reloads and goes when the tab closes (D20). */
const KEY_KEY = "poetool.ai.key";
const PKCE_KEY = "poetool.ai.pkce";

/** The cheapest strong paid pick (see RECOMMENDED_PAID): under a tenth of a cent a question. */
export const DEFAULT_PAID_MODEL = "~deepseek/deepseek-flash-latest";
/** OpenRouter's free router: picks an available free model that can answer in the requested format. */
export const DEFAULT_FREE_MODEL = "openrouter/free";
/** Free mode's connect flow caps the key at $1: with no credit nothing is charged, and if credit is added later the cap still holds. */
export const FREE_KEY_LIMIT = 1;
/** Rough size of one question with a full build summary, for the cost estimate. */
const TYPICAL_TOKENS = { prompt: 6000, completion: 1500 };
const ANSWER_TIMEOUT_MS = 120_000;

/** Model preferences, kept on the device. Never the key. */
interface Stored {
  free?: boolean;
  freeModel?: string;
  paidModel?: string;
  /** Model ids the player ticked to show in the model pickers; unset means the recommended set. */
  shown?: string[];
}

export interface AiState {
  key: string | null;
  /** Free models only. */
  free: boolean;
  model: string;
  /** Model ids ticked for the pickers, or null for the recommended set. */
  shown: string[] | null;
}

function readStored(): Stored {
  try {
    const saved = (JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Stored | null) ?? {};
    const shown = Array.isArray(saved.shown) ? saved.shown.filter((id): id is string => typeof id === "string").slice(0, 200) : undefined;
    return { free: saved.free, freeModel: saved.freeModel, paidModel: saved.paidModel, shown };
  } catch {
    return {};
  }
}

function readKey(): string | null {
  try {
    return sessionStorage.getItem(KEY_KEY);
  } catch {
    return null;
  }
}

const stored = readStored();
let key = readKey();
const router: { free: boolean; freeModel: string; paidModel: string; shown?: string[] } = {
  free: stored.free ?? true,
  freeModel: stored.freeModel || DEFAULT_FREE_MODEL,
  paidModel: stored.paidModel || DEFAULT_PAID_MODEL,
  shown: stored.shown,
};

function snapshot(): AiState {
  return { key, free: router.free, model: router.free ? router.freeModel : router.paidModel, shown: router.shown ?? null };
}

let state = snapshot();
const listeners = new Set<() => void>();

function writePreferences() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(router));
  } catch {
    // The tab can still use AI when the browser blocks persistence.
  }
}

function writeKey() {
  try {
    if (key) sessionStorage.setItem(KEY_KEY, key);
    else sessionStorage.removeItem(KEY_KEY);
  } catch {
    // Blocked storage: the key still works until the page reloads.
  }
}

// Rewrite older storage with model preferences only, dropping any key or provider saved by earlier versions.
writePreferences();

function publish() {
  state = snapshot();
  writePreferences();
  writeKey();
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAi(): AiState {
  return useSyncExternalStore(subscribe, () => state);
}

// Outside a browser (tools/ai/ask.mjs in a GitHub workflow) there is no page to secure.
const inBrowser = typeof window !== "undefined";

function requireSecureContext() {
  if (inBrowser && !window.isSecureContext) throw new AiError("Open POETool over HTTPS to use an API key.");
}

export function saveKey(next: string) {
  requireSecureContext();
  key = next.trim();
  publish();
}

export function setModel(model: Pick<ModelInfo, "id" | "free">) {
  router.free = model.free;
  if (model.free) router.freeModel = model.id;
  else router.paidModel = model.id;
  publish();
}

/** Sets which models the pickers show. The model in use always stays available. */
export function setShownModels(ids: string[] | null) {
  router.shown = ids ? [...new Set(ids)] : undefined;
  publish();
}

export function forgetKey() {
  key = null;
  publish();
}

// Connect with OpenRouter (OAuth PKCE) ------------------------------------------------------

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** Where OpenRouter sends the player back: the app's own address, without the hash route. */
const callbackUrl = () => (inBrowser ? new URL(import.meta.env.BASE_URL, window.location.origin).href : "https://poe2.ritzcar.dev/");

export async function startConnect(limitUsd: number) {
  requireSecureContext();
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const stateToken = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state: stateToken }));
  const url = new URL("https://openrouter.ai/auth");
  url.searchParams.set("callback_url", callbackUrl());
  url.searchParams.set("code_challenge", base64url(digest));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("key_label", "POETool");
  url.searchParams.set("limit", String(limitUsd));
  url.searchParams.set("state", stateToken);
  window.location.assign(url.href);
}

/**
 * OpenRouter returns to the app with ?code=…&state=…. Moves them into the AI page's route so the
 * page can finish connecting, and keeps them out of the address bar.
 */
export function takeConnectCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (!code) return;
  if (!sessionStorage.getItem(PKCE_KEY)) {
    window.history.replaceState(null, "", `${window.location.pathname}#/ai`);
    return;
  }
  const q = new URLSearchParams({ code, state: params.get("state") ?? "" });
  window.history.replaceState(null, "", `${window.location.pathname}#/ai?${q.toString()}`);
}

let exchange: { code: string; done: Promise<void> } | null = null;

/** Exchanges the code for a key once, however many times the page asks (React may run effects twice). */
export function finishConnect(code: string, returnedState: string): Promise<void> {
  if (exchange?.code !== code) exchange = { code, done: exchangeCode(code, returnedState) };
  return exchange.done;
}

async function exchangeCode(code: string, returnedState: string): Promise<void> {
  requireSecureContext();
  const raw = sessionStorage.getItem(PKCE_KEY);
  sessionStorage.removeItem(PKCE_KEY);
  if (!raw) throw new AiError("This connection was already finished or has expired. Connect again.");
  const saved = JSON.parse(raw) as { verifier: string; state: string };
  if (saved.state !== returnedState) throw new AiError("The connection didn't come from this page. Connect again.");
  const res = await fetch(`${API}/auth/keys`, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: saved.verifier, code_challenge_method: "S256" }),
  });
  if (!res.ok)
    throw new AiError(
      res.status === 403
        ? "The connection expired (it lasts 10 minutes). Connect again."
        : `OpenRouter answered with status ${res.status}.`,
    );
  const { key } = (await res.json()) as { key?: string };
  if (!key) throw new AiError("OpenRouter didn't send a key back. Connect again.");
  saveKey(key);
}

// Models, key info, chat -----------------------------------------------------------------------

export interface ModelInfo {
  id: string;
  name: string;
  created: number;
  /** US dollars per token. */
  prompt: number;
  completion: number;
  free: boolean;
  /** Follows a JSON schema exactly; otherwise it gets JSON mode and the shape in the prompt. */
  structured: boolean;
  /** Thinks before answering. Its thinking counts against the reply's length, so it's asked to keep it short. */
  reasoning?: boolean;
}

interface RawModel {
  id: string;
  name: string;
  created?: number;
  pricing?: { prompt?: string; completion?: string };
  supported_parameters?: string[];
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
}

let modelsCache: Promise<ModelInfo[]> | null = null;

/** Text models that can answer in JSON, newest first. */
export function listModels(): Promise<ModelInfo[]> {
  modelsCache ??= fetch(`${API}/models`)
    .then((r) => {
      if (!r.ok) throw new AiError("Couldn't load OpenRouter's model list.");
      return r.json() as Promise<{ data: RawModel[] }>;
    })
    .then(({ data }) =>
      data
        .filter((m) => {
          const params = m.supported_parameters ?? [];
          const out = m.architecture?.output_modalities ?? ["text"];
          const prices = [Number(m.pricing?.prompt), Number(m.pricing?.completion)];
          return (
            !m.id.endsWith(":batch") &&
            (params.includes("structured_outputs") || params.includes("response_format")) &&
            out.includes("text") &&
            !out.includes("audio") &&
            prices.every((p) => Number.isFinite(p) && p >= 0)
          );
        })
        .map((m) => {
          const prompt = Number(m.pricing?.prompt ?? 0);
          const completion = Number(m.pricing?.completion ?? 0);
          return {
            id: m.id,
            name: m.name,
            created: m.created ?? 0,
            prompt,
            completion,
            free: prompt === 0 && completion === 0,
            structured: (m.supported_parameters ?? []).includes("structured_outputs"),
            reasoning: (m.supported_parameters ?? []).includes("reasoning"),
          };
        })
        .sort((a, b) => b.created - a.created),
    )
    .catch((err: unknown) => {
      modelsCache = null;
      throw err;
    });
  return modelsCache;
}

/**
 * Recommended free picks, checked against OpenRouter's list on 6 December 2026. Free models change
 * often and are shared by everyone, so any of them can be busy; `tools/ai/models.mjs` re-checks them.
 */
export const RECOMMENDED_FREE: { id: string; why: string }[] = [
  { id: "openrouter/free", why: "OpenRouter picks a free model that's available right now." },
  {
    id: "baidu/ernie-5.5-flash-preview:free",
    why: "Fast, answers in the exact format, and thinks only briefly. The most reliable free pick.",
  },
  { id: "nvidia/nemotron-3.5-super-vl:free", why: "A strong free model that answers in the exact format." },
  { id: "google/gemma-4-31b-it:free", why: "Google's free Gemma. Popular, so its free provider is often busy." },
];

/** The free router isn't in the model list; it's always offered in free mode. */
export const FREE_ROUTER: ModelInfo = {
  id: "openrouter/free",
  name: "OpenRouter: any free model",
  created: 0,
  prompt: 0,
  completion: 0,
  free: true,
  structured: true,
  reasoning: true,
};

/**
 * Recommended low-cost paid picks, checked against OpenRouter's list on 6 December 2026. All answer
 * in the exact format. Prices are per million tokens in / out; a question sends about 8,000 tokens.
 * The "~…-latest" ids are OpenRouter's aliases, which move to the newest version by themselves.
 */
export const RECOMMENDED_PAID: { id: string; why: string }[] = [
  {
    id: "~deepseek/deepseek-flash-latest",
    why: "DeepSeek Flash: the cheapest strong model ($0.02 / $0.20), well under a tenth of a cent a question. The recommended paid pick.",
  },
  {
    id: "meta/muse-spark-1.3-contributor",
    why: "Muse Spark 1.3 Contributor: a little dearer to read builds ($0.10 / $0.20), still under a cent.",
  },
  { id: "~anthropic/claude-haiku-latest", why: "Claude Haiku: careful and quick ($0.10 / $0.50), about a cent a question." },
];

/** What the pickers show when the player hasn't chosen: the recommended free and low-cost models, and the one in use. */
export function shownModels(all: ModelInfo[], ai: Pick<AiState, "shown" | "model">) {
  const ids = new Set(ai.shown ?? [...RECOMMENDED_FREE, ...RECOMMENDED_PAID].map((r) => r.id));
  ids.add(ai.model);
  return [FREE_ROUTER, ...all].filter((m) => ids.has(m.id));
}

/** Why a recommended model is recommended, if it is. */
export function recommendation(id: string): string | undefined {
  return [...RECOMMENDED_FREE, ...RECOMMENDED_PAID].find((r) => r.id === id)?.why;
}

// What happened the last time each model was asked, on this device (no build data). -----------

const RESULTS_KEY = "poetool.ai.results.v1";

export interface ModelResult {
  ok: boolean;
  /** Short reason when it failed: "busy", "empty", "format", "limit", "error". */
  note?: string;
  at: number;
}

export function readModelResults(): Record<string, ModelResult> {
  try {
    return (JSON.parse(localStorage.getItem(RESULTS_KEY) ?? "{}") as Record<string, ModelResult>) ?? {};
  } catch {
    return {};
  }
}

function recordResult(model: string, result: Omit<ModelResult, "at">) {
  if (!inBrowser) return;
  try {
    const all = readModelResults();
    all[model] = { ...result, at: Date.now() };
    localStorage.setItem(RESULTS_KEY, JSON.stringify(all));
  } catch {
    // Not being able to remember a result never stops a question.
  }
}

export const questionCost = (m: ModelInfo) => m.prompt * TYPICAL_TOKENS.prompt + m.completion * TYPICAL_TOKENS.completion;

export function costPerQuestion(m: ModelInfo): string {
  const usd = questionCost(m);
  if (usd === 0) return "free";
  if (usd < 0.01) return "under 1¢ a question";
  return `about ${Math.round(usd * 100)}¢ a question`;
}

export interface KeyInfo {
  limit: number | null;
  remaining: number | null;
  usage: number;
}

export async function keyInfo(key: string): Promise<KeyInfo> {
  const res = await fetch(`${API}/key`, { headers: { Authorization: `Bearer ${key}` }, redirect: "error" });
  if (res.status === 401) throw new AiError("OpenRouter didn't accept this key. Forget it, then connect again or paste a new one.");
  if (!res.ok) throw new AiError(statusMessage(res.status, `OpenRouter answered with status ${res.status}.`));
  const { data } = (await res.json()) as { data: { limit: number | null; limit_remaining: number | null; usage: number } };
  return { limit: data.limit, remaining: data.limit_remaining, usage: data.usage };
}

export class AiError extends Error {
  /** What the player can do about it, when it's on the settings page. */
  readonly fix?: "settings";
  constructor(message: string, fix?: "settings") {
    super(message);
    this.fix = fix;
  }
}

/** OpenRouter's own reason for a refusal: its message and, for provider errors, the provider's raw text. */
interface ErrorBody {
  error?: { message?: string; metadata?: { raw?: unknown; provider_name?: string } };
}

/**
 * A 429 on a free model is usually the model's provider limiting everyone ("rate-limited upstream"),
 * not the player's own allowance. OpenRouter says which in the error, so the message says which too.
 */
export function rateLimitMessage(body: ErrorBody | null, model: string, free: boolean): string {
  const text =
    `${body?.error?.message ?? ""} ${typeof body?.error?.metadata?.raw === "string" ? body.error.metadata.raw : ""}`.toLowerCase();
  const name = model === DEFAULT_FREE_MODEL ? "Every free model OpenRouter tried" : model.replace(/:free$/, "");
  if (/per-day|per day|daily/.test(text))
    return "You've used today's free questions on OpenRouter (50 a day, or 1,000 once you've bought $10 of credit). Come back tomorrow, or switch to a paid model.";
  if (/per-min|per minute/.test(text)) return "That's more than 20 free questions in a minute. Wait a minute, then ask again.";
  if (free || /upstream|temporarily|provider/.test(text))
    return `${name} is busy for everyone right now: its free provider is limiting requests. This isn't your limit. Try another free model, or wait a few minutes.`;
  return "OpenRouter is limiting how often this key can ask. Wait a minute, then ask again.";
}

function statusMessage(status: number, fallback: string, free = false): string {
  if (status === 401) return "OpenRouter didn't accept the key. Check it in AI settings, or connect again.";
  if (status === 402)
    return free
      ? "OpenRouter refused the free request; this happens when an account's balance is below zero. Check your account on openrouter.ai."
      : "The OpenRouter key is out of credit. Add credit at openrouter.ai, or raise the key's limit.";
  if (status === 429) return rateLimitMessage(null, "", free);
  if (status === 404)
    return free
      ? "No free model could take this question. Some free models need permission in your OpenRouter privacy settings (openrouter.ai/settings/privacy); allow them there, or pick another free model."
      : "No provider for that model could take this question. Pick another model in AI settings.";
  if (status === 502 || status === 503) return "That model isn't answering right now. Ask again, or pick another model in AI settings.";
  return fallback;
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

/**
 * One JSON answer. Models that support it must follow the schema exactly; others get JSON mode and
 * rely on the shape described in the prompt. Returns the parsed answer and the model that ran (the
 * free router names the model it picked).
 */
export async function chatJson(opts: {
  key: string;
  model: string;
  structured: boolean;
  free: boolean;
  /** The model thinks first; unknown means ask for short thinking only where it's supported. */
  reasoning?: boolean;
  messages: ChatMessage[];
  schema: object;
  signal?: AbortSignal;
}): Promise<{ json: unknown; model: string }> {
  requireSecureContext();
  const messages = opts.messages.map((message) => ({
    ...message,
    content: (opts.key ? message.content.replaceAll(opts.key, "[REDACTED]") : message.content).replace(
      /\bsk-or-v1-[a-z0-9]{24,}\b/gi,
      "[REDACTED]",
    ),
  }));
  // Every free model today thinks before it answers, and its thinking counts against max_tokens: with
  // 4,000 they often ran out before writing anything. Short thinking and more room fix that; free
  // tokens cost nothing. An empty reply is asked once more (the free router may pick another model).
  let last: AiError | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await chatOnce(opts, messages);
    if ("json" in result) {
      recordResult(result.model, { ok: true });
      if (result.model !== opts.model) recordResult(opts.model, { ok: true });
      return result;
    }
    last = result.error;
    if (result.note !== "empty") {
      recordResult(opts.model, { ok: false, note: result.note });
      throw result.error;
    }
  }
  recordResult(opts.model, { ok: false, note: "empty" });
  throw last!;
}

type Attempt = { json: unknown; model: string } | { error: AiError; note: string };

async function chatOnce(opts: Parameters<typeof chatJson>[0], messages: { role: string; content: string }[]): Promise<Attempt> {
  let res: Response;
  try {
    res = await fetch(`${API}/chat/completions`, {
      method: "POST",
      // Two minutes is generous for one answer; a stuck request otherwise spins forever.
      signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(ANSWER_TIMEOUT_MS)]) : AbortSignal.timeout(ANSWER_TIMEOUT_MS),
      redirect: "error",
      headers: {
        Authorization: `Bearer ${opts.key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": callbackUrl(),
        "X-Title": "POETool",
      },
      body: JSON.stringify({
        model: opts.model,
        messages,
        max_tokens: opts.free ? 16000 : 8000,
        // Only where supported: with require_parameters, an unsupported parameter rules a model out.
        ...(opts.reasoning ? { reasoning: { effort: "low", exclude: true } } : {}),
        response_format: opts.structured
          ? { type: "json_schema", json_schema: { name: "advice", strict: true, schema: opts.schema } }
          : { type: "json_object" },
        provider: { require_parameters: true },
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError")
      return { error: new AiError("The model took more than two minutes to answer. Ask again, or pick a faster model."), note: "busy" };
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    return { error: new AiError("Couldn't reach OpenRouter. Check your connection, then ask again."), note: "error" };
  }
  if (!res.ok) {
    const fix = [401, 402, 403, 404].includes(res.status) ? "settings" : undefined;
    if (res.status === 429) {
      const body = (await res.json().catch(() => null)) as ErrorBody | null;
      const message = rateLimitMessage(body, opts.model, opts.free);
      return { error: new AiError(message), note: /today|minute/.test(message) ? "limit" : "busy" };
    }
    return {
      error: new AiError(statusMessage(res.status, `OpenRouter answered with status ${res.status}.`, opts.free), fix),
      note: res.status === 502 || res.status === 503 ? "busy" : "error",
    };
  }
  const body = (await res.json()) as {
    model?: string;
    error?: { message?: string; code?: number };
    choices?: { message?: { content?: string | null }; finish_reason?: string; error?: { message?: string } }[];
  };
  const choice = body.choices?.[0];
  const failure = body.error ?? choice?.error;
  if (failure) {
    const busy = body.error?.code === 429 || /rate|limit|busy|overload/i.test(failure.message ?? "");
    return {
      error: new AiError(
        busy
          ? rateLimitMessage({ error: { message: failure.message } }, opts.model, opts.free)
          : "The model stopped before it could finish. Try again or choose another model.",
      ),
      note: busy ? "busy" : "error",
    };
  }
  const content = choice?.message?.content;
  if (!content?.trim()) {
    return {
      error: new AiError(
        choice?.finish_reason === "length"
          ? "The model spent its whole reply thinking and wrote no answer. Ask again, or pick another model (ERNIE thinks briefly)."
          : "The model sent an empty answer. Ask again, or pick another model.",
      ),
      note: "empty",
    };
  }
  try {
    // JSON mode can still wrap the object in a code fence or a sentence; take the outermost braces.
    const text = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
    return { json: JSON.parse(text), model: body.model ?? opts.model };
  } catch {
    return {
      error: new AiError(
        choice?.finish_reason === "length"
          ? "The answer was cut off before it finished. Ask a narrower question."
          : "The model's answer wasn't in the expected format. Ask again, or try another model.",
      ),
      note: "format",
    };
  }
}
