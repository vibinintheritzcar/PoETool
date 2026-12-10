// The player's own OpenRouter connection. The key never leaves this browser except to call
// OpenRouter: the site's Worker never sees it.
//
// Connect uses OpenRouter's OAuth PKCE flow: the player signs in on openrouter.ai, which creates
// a key with a spend limit they choose and sends them back here with a one-time code.

const API = "https://openrouter.ai/api/v1";
const KEY = "ec.ai.key";
const PKCE = "ec.ai.pkce";
const MODEL = "ec.ai.model";

/** Cheap, can call tools and read screenshots. Chosen 2026-12-10 from OpenRouter's list. */
export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1017";

export class AiError extends Error {}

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

export const looksLikeKey = (s: string) => /^sk-or-[A-Za-z0-9-]{20,}$/.test(s.trim());

// ---- Connect (OAuth PKCE) ----

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const callbackUrl = () => `${window.location.origin}/`;

export async function startConnect(limitUsd: number, remember: boolean) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state, remember, back: window.location.hash }));
  const url = new URL("https://openrouter.ai/auth");
  url.searchParams.set("callback_url", callbackUrl());
  url.searchParams.set("code_challenge", base64url(digest));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("key_label", "Exile Companion");
  url.searchParams.set("limit", String(limitUsd));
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
}

let models: Promise<ModelInfo[]> | undefined;

/** Models that can use tools, cheapest first. */
export function loadModels(): Promise<ModelInfo[]> {
  models ??= fetch(`${API}/models`)
    .then((r) => r.json())
    .then((d: { data: { id: string; name: string; pricing?: { prompt?: string; completion?: string }; supported_parameters?: string[]; architecture?: { input_modalities?: string[] } }[] }) =>
      d.data
        .filter((m) => m.supported_parameters?.includes("tools"))
        .map((m) => ({
          id: m.id,
          name: m.name,
          inPrice: Number(m.pricing?.prompt ?? 0) * 1e6,
          outPrice: Number(m.pricing?.completion ?? 0) * 1e6,
          images: m.architecture?.input_modalities?.includes("image") ?? false,
        }))
        .filter((m) => m.inPrice > 0 || m.id.endsWith(":free"))
        .sort((a, b) => a.inPrice + a.outPrice / 4 - (b.inPrice + b.outPrice / 4)),
    )
    .catch((e) => {
      models = undefined;
      throw e;
    });
  return models;
}

export const getModel = () => localStorage.getItem(MODEL) ?? DEFAULT_MODEL;
export const setModel = (id: string) => localStorage.setItem(MODEL, id);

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
      model: getModel(),
      messages,
      tools: opts.tools?.length ? opts.tools : undefined,
      response_format: opts.json ? { type: "json_object" } : undefined,
      usage: { include: true },
      max_tokens: 1500,
    }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (res.status === 401) throw new AiError("OpenRouter didn't accept your key. Connect again.");
    if (res.status === 402) throw new AiError("Your OpenRouter key is out of credit or past its limit. Top up or raise the limit on openrouter.ai.");
    if (res.status === 429) throw new AiError("OpenRouter says slow down. Try again in a moment.");
    throw new AiError(body.error?.message ? `OpenRouter: ${body.error.message}` : `OpenRouter answered ${res.status}.`);
  }
  const data = (await res.json()) as { choices?: { message: Completion["message"] }[]; usage?: { cost?: number }; error?: { message?: string } };
  const message = data.choices?.[0]?.message;
  if (!message) throw new AiError(data.error?.message ? `OpenRouter: ${data.error.message}` : "The model sent an empty answer. Try again.");
  return { message: { role: "assistant", content: message.content ?? null, tool_calls: message.tool_calls?.length ? message.tool_calls : undefined }, cost: data.usage?.cost };
}
