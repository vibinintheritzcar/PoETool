// OpenRouter, with the player's own key. The key stays in this browser and is sent only to
// openrouter.ai. By default it lives in memory for this visit; "Remember on this device" keeps it
// in localStorage, which OpenRouter advises against for long-lived keys, so the connect flow makes
// a key just for POETool with a spending cap.
// Free mode uses only OpenRouter's free models: an account with no credit works, within
// OpenRouter's free limits (20 requests a minute; 50 a day until $10 of credit has been bought).
import { useSyncExternalStore } from "react";

const API = "https://openrouter.ai/api/v1";
const STORE_KEY = "poetool.ai.v1";
const PKCE_KEY = "poetool.ai.pkce";

export const DEFAULT_PAID_MODEL = "anthropic/claude-sonnet-5.5";
/** OpenRouter's free router: picks an available free model that can answer in the requested format. */
export const DEFAULT_FREE_MODEL = "openrouter/free";
/** Free mode's connect flow caps the key at $1: with no credit nothing is charged, and if credit is added later the cap still holds. */
export const FREE_KEY_LIMIT = 1;
/** Rough size of one question with a full build summary, for the cost estimate. */
const TYPICAL_TOKENS = { prompt: 6000, completion: 1500 };

interface Stored {
  key?: string;
  remember?: boolean;
  free?: boolean;
  freeModel?: string;
  paidModel?: string;
}

export interface AiState {
  key: string | null;
  remember: boolean;
  /** Free models only. */
  free: boolean;
  freeModel: string;
  paidModel: string;
  /** The model questions go to: the free or the paid choice. */
  model: string;
}

function withModel(s: Omit<AiState, "model">): AiState {
  return { ...s, model: s.free ? s.freeModel : s.paidModel };
}

function readStored(): AiState {
  let s: Stored = {};
  try {
    s = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Stored;
  } catch {
    // Unreadable storage starts fresh.
  }
  return withModel({
    key: s.remember && s.key ? s.key : null,
    remember: !!s.remember,
    // New players start on free models: nothing to pay to try it.
    free: s.free ?? true,
    freeModel: s.freeModel || DEFAULT_FREE_MODEL,
    paidModel: s.paidModel || DEFAULT_PAID_MODEL,
  });
}

let state: AiState = readStored();
const listeners = new Set<() => void>();

function set(next: Partial<Omit<AiState, "model">>) {
  state = withModel({ ...state, ...next });
  const stored: Stored = { remember: state.remember, free: state.free, freeModel: state.freeModel, paidModel: state.paidModel };
  if (state.remember && state.key) stored.key = state.key;
  localStorage.setItem(STORE_KEY, JSON.stringify(stored));
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAi(): AiState {
  return useSyncExternalStore(subscribe, () => state);
}

export const getAi = () => state;
export const saveKey = (key: string, remember: boolean) => set({ key: key.trim(), remember });
export const setRemember = (remember: boolean) => set({ remember });
export const setModel = (model: string) => set(state.free ? { freeModel: model } : { paidModel: model });
export const setFree = (free: boolean) => set({ free });
export const forgetKey = () => set({ key: null, remember: false });

// Connect with OpenRouter (OAuth PKCE) ------------------------------------------------------

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Where OpenRouter sends the player back: the app's own address, without the hash route. */
const callbackUrl = () => new URL(import.meta.env.BASE_URL, window.location.origin).href;

export async function startConnect(limitUsd: number, remember: boolean) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const stateToken = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state: stateToken, remember }));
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
  if (!code || !sessionStorage.getItem(PKCE_KEY)) return;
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
  const raw = sessionStorage.getItem(PKCE_KEY);
  sessionStorage.removeItem(PKCE_KEY);
  if (!raw) throw new AiError("This connection was already finished or has expired. Connect again.");
  const saved = JSON.parse(raw) as { verifier: string; state: string; remember: boolean };
  if (saved.state !== returnedState) throw new AiError("The connection didn't come from this page. Connect again.");
  const res = await fetch(`${API}/auth/keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: saved.verifier, code_challenge_method: "S256" }),
  });
  if (!res.ok) throw new AiError(res.status === 403 ? "The connection expired (it lasts 10 minutes). Connect again." : await errorText(res));
  const { key } = (await res.json()) as { key?: string };
  if (!key) throw new AiError("OpenRouter didn't send a key back. Connect again.");
  saveKey(key, saved.remember);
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

/** Recommended paid picks, in order, when OpenRouter has them: balanced, cheapest, strongest. */
export const RECOMMENDED_PAID: { id: string; why: string }[] = [
  { id: "anthropic/claude-sonnet-5.5", why: "Recommended: good advice at a fair price." },
  { id: "anthropic/claude-haiku-5.5", why: "Cheapest paid model: a fraction of a cent a question." },
  { id: "anthropic/claude-opus-5.5", why: "Most careful, at about twice the price." },
];

/** Recommended free picks. Free models change often; the router always finds one that's up. */
export const RECOMMENDED_FREE: { id: string; why: string }[] = [
  { id: "openrouter/free", why: "Recommended: OpenRouter picks a free model that's available right now." },
  { id: "nvidia/nemotron-3.5-super-vl:free", why: "A strong free model that answers in the exact format." },
  { id: "google/gemma-4-31b-it:free", why: "Google's free Gemma model." },
  { id: "baidu/ernie-5.5-flash-preview:free", why: "A fast free model that answers in the exact format." },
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
};

export function costPerQuestion(m: ModelInfo): string {
  const usd = m.prompt * TYPICAL_TOKENS.prompt + m.completion * TYPICAL_TOKENS.completion;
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
  const res = await fetch(`${API}/key`, { headers: { Authorization: `Bearer ${key}` } });
  if (res.status === 401) throw new AiError("OpenRouter didn't accept this key. Forget it, then connect again or paste a new one.");
  if (!res.ok) throw new AiError(statusMessage(res.status, await errorText(res)));
  const { data } = (await res.json()) as { data: { limit: number | null; limit_remaining: number | null; usage: number } };
  return { limit: data.limit, remaining: data.limit_remaining, usage: data.usage };
}

export class AiError extends Error {
  constructor(
    message: string,
    /** What the player can do about it, when it's on the settings page. */
    readonly fix?: "settings",
  ) {
    super(message);
  }
}

async function errorText(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    return body.error?.message ?? `OpenRouter answered with status ${res.status}.`;
  } catch {
    return `OpenRouter answered with status ${res.status}.`;
  }
}

function statusMessage(status: number, fallback: string, free = false): string {
  if (status === 401) return "OpenRouter didn't accept the key. Check it on the AI advice page, or connect again.";
  if (status === 402)
    return free
      ? "OpenRouter refused the free request; this happens when an account's balance is below zero. Check your account on openrouter.ai."
      : "The OpenRouter key is out of credit. Add credit at openrouter.ai, or raise the key's limit.";
  if (status === 429)
    return free
      ? "You've reached OpenRouter's free limit: 20 questions a minute, and 50 a day until you've bought $10 of credit. Wait a minute or come back tomorrow, or switch to paid models."
      : "OpenRouter is limiting how often this key can ask. Wait a minute, then ask again.";
  if (status === 404)
    return free
      ? "No free model could take this question. Some free models need permission in your OpenRouter privacy settings (openrouter.ai/settings/privacy); allow them there, or pick another free model."
      : "No provider for that model could take this question. Pick another model on the AI advice page.";
  if (status === 502 || status === 503) return "That model isn't answering right now. Ask again, or pick another model on the AI advice page.";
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
  messages: ChatMessage[];
  schema: object;
  signal?: AbortSignal;
}): Promise<{ json: unknown; model: string }> {
  let res: Response;
  try {
    res = await fetch(`${API}/chat/completions`, {
      method: "POST",
      signal: opts.signal,
      headers: {
        Authorization: `Bearer ${opts.key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": callbackUrl(),
        "X-Title": "POETool",
      },
      body: JSON.stringify({
        model: opts.model,
        messages: opts.messages,
        max_tokens: 4000,
        response_format: opts.structured
          ? { type: "json_schema", json_schema: { name: "advice", strict: true, schema: opts.schema } }
          : { type: "json_object" },
        provider: { require_parameters: true },
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new AiError("Couldn't reach OpenRouter. Check your connection, then ask again.");
  }
  if (!res.ok) {
    const fix = res.status === 401 || res.status === 402 || res.status === 404 ? "settings" : undefined;
    throw new AiError(statusMessage(res.status, await errorText(res), opts.free), fix);
  }
  const body = (await res.json()) as {
    model?: string;
    error?: { message?: string };
    choices?: { message?: { content?: string }; finish_reason?: string; error?: { message?: string } }[];
  };
  const choice = body.choices?.[0];
  const failure = body.error?.message ?? choice?.error?.message;
  if (failure) throw new AiError(`The model stopped with an error: ${failure}`);
  const content = choice?.message?.content;
  if (!content) throw new AiError("The model sent an empty answer. Ask again.");
  try {
    // JSON mode can still wrap the object in a code fence or a sentence; take the outermost braces.
    const text = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
    return { json: JSON.parse(text), model: body.model ?? opts.model };
  } catch {
    throw new AiError(
      choice?.finish_reason === "length" ? "The answer was cut off before it finished. Ask a narrower question." : "The model's answer wasn't in the expected format. Ask again, or try another model.",
    );
  }
}
