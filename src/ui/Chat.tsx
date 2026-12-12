import { ImagePlus, MessagesSquare, SendHorizontal, Settings2, SquarePen, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ask, HELPER_NAME, relevantCards } from "../ai/agent.ts";
import { costsNothing, CreditError, forgetKey, FREE_ALLOWANCE, getModel, groupModels, isFreeOnly, loadModels, pickFreeModel, readsImages, setModel, type ContentPart, type Message, type ModelInfo } from "../ai/openrouter.ts";
import type { Card } from "../ai/tools.ts";
import { CardList } from "./Cards.tsx";
import { CHAT_KEEP, CHAT_SAVED_EVENT, CHAT_STORE, CHAT_SYNC_EVENT, clearMarker, mergeChats, sameChat, stampEntry, withIds, type ChatEntry } from "../ai/chatStore.ts";

interface Entry extends ChatEntry {
  hadImage?: boolean;
  cards?: Card[];
  cost?: number;
  error?: boolean;
  creditError?: boolean;
}

const STORE = CHAT_STORE;
const HISTORY = 12;
export const SUGGESTIONS = ["What should I do next?", "Where do I get more Spirit?", "What do my resistances need to be for the next act?"];

const PENDING = "ec.chat.pending";

/** A question asked before the AI was connected, answered as soon as it is. */
export function setPendingQuestion(text: string | undefined) {
  if (text) sessionStorage.setItem(PENDING, text);
  else sessionStorage.removeItem(PENDING);
}
export const getPendingQuestion = () => sessionStorage.getItem(PENDING) ?? undefined;

/** The helper's opening message, shown in an empty chat (connected or not). */
export function Greeting() {
  return (
    <div className="msg msg-assistant msg-greet">
      <p className="msg-from">{HELPER_NAME}</p>
      <p>Hi! Ask me about mechanics, prices, loot or your build. I look things up for the current patch instead of guessing.</p>
    </div>
  );
}

/** Other parts of the app (the Loot tab) can hand the chat a message or screenshot. */
export function sendToChat(text: string, image?: string) {
  window.dispatchEvent(new CustomEvent("ec-chat-send", { detail: { text, image } }));
}

let attachedFromOutside: string | undefined;

/**
 * Puts a picture in the chat's box without sending it, so the player can say what they want to
 * know (the overlay's screenshot hotkey). A chat that isn't drawn yet picks it up when it is.
 */
export function attachToChat(image: string) {
  attachedFromOutside = image;
  window.dispatchEvent(new CustomEvent("ec-chat-attach", { detail: { image } }));
}

/** False when the chosen model is known not to read pictures. */
function useReadsImages(): boolean {
  const [models, setModels] = useState<ModelInfo[]>();
  const [model, setModelId] = useState(getModel);
  useEffect(() => {
    loadModels().then(setModels, () => {});
    const on = () => setModelId(getModel());
    window.addEventListener("ec-ai-model", on);
    return () => window.removeEventListener("ec-ai-model", on);
  }, []);
  return readsImages(models, model);
}

function loadEntries(): Entry[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(saved) ? withIds(saved.filter((e): e is Entry => !!e && typeof e === "object" && typeof e.text === "string")) : [];
  } catch {
    return [];
  }
}

/** Shrinks a screenshot to at most 1600px on its long side, as JPEG, to keep the AI cheap. */
export async function imageToDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Just enough formatting for model answers: paragraphs, bullet lists and **bold**. */
function Formatted({ text }: { text: string }) {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part));
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>);
    list = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const bullet = line.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
    if (bullet) list.push(bullet[1]);
    else {
      flush();
      if (line) blocks.push(<p key={blocks.length}>{inline(line.replace(/^#+\s*/, ""))}</p>);
    }
  }
  flush();
  return <>{blocks}</>;
}

function ModelPicker() {
  const [models, setModels] = useState<ModelInfo[]>();
  const [current, setCurrent] = useState(getModel);
  useEffect(() => {
    loadModels().then(setModels).catch(() => {});
    const onModel = () => setCurrent(getModel());
    window.addEventListener("ec-ai-model", onModel);
    return () => window.removeEventListener("ec-ai-model", onModel);
  }, []);
  const grouped = models ? groupModels(models) : undefined;
  // A free-only key can't pay for anything, so paid models aren't offered.
  const freeOnly = isFreeOnly();
  // Only models at $0 right now: the request is refused otherwise (checkFreeOnly).
  const freeList = (grouped?.free ?? []).filter((m) => !freeOnly || costsNothing(m));
  const paidList = freeOnly ? [] : (grouped?.paid ?? []);
  const premiumList = freeOnly ? [] : (grouped?.premium ?? []);
  const hasCurrent =
    freeList.some((m) => m.id === current) ||
    paidList.some((m) => m.id === current) ||
    premiumList.some((m) => m.id === current);

  return (
    <label className="chat-model">
      Model
      <select
        value={current}
        onChange={(e) => {
          setModel(e.target.value);
          setCurrent(e.target.value);
        }}
      >
        {(!models || !hasCurrent) && <option value={current}>{current}</option>}
        {freeList.length > 0 && (
          <optgroup label="Free models">
            {freeList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.limitedFree ? "Limited free" : "Free"}
                {m.images ? " · images" : ""})
              </option>
            ))}
          </optgroup>
        )}
        {paidList.length > 0 && (
          <optgroup label="Recommended (fast & cheap)">
            {paidList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (${m.inPrice.toFixed(2)} / ${m.outPrice.toFixed(2)})
              </option>
            ))}
          </optgroup>
        )}
        {premiumList.length > 0 && (
          <optgroup label="Premium (costs more)">
            {premiumList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} — costs more (${m.inPrice.toFixed(2)} / ${m.outPrice.toFixed(2)})
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </label>
  );
}

export function Chat({ onClose }: { onClose?: () => void } = {}) {
  const [entries, setEntries] = useState<Entry[]>(loadEntries);
  const [input, setInput] = useState("");
  const [image, setImage] = useState<string | undefined>(() => {
    const img = attachedFromOutside;
    attachedFromOutside = undefined;
    return img;
  });
  const readsImagesNow = useReadsImages();
  const [busy, setBusy] = useState<string>();
  const [settings, setSettings] = useState(false);
  const abort = useRef<AbortController>(undefined);
  const end = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const shown = entries.filter((e) => !e.cleared);

  // Saves merged with what's saved, so messages another window added meanwhile aren't lost.
  useEffect(() => {
    const merged = mergeChats(entries, loadEntries());
    const json = JSON.stringify(merged);
    if (localStorage.getItem(STORE) !== json) {
      try {
        localStorage.setItem(STORE, json);
      } catch {
        // Storage full or private mode: the chat still works for this visit.
      }
      window.dispatchEvent(new Event(CHAT_SAVED_EVENT));
    }
    if (!sameChat(merged, entries)) setEntries(merged);
    end.current?.scrollIntoView({ block: "nearest" });
  }, [entries, busy]);

  // Another window (the overlay's companion, or a linked tab) changed the chat: merge it in, even
  // while an answer is on its way here (the answer is added to the merged chat when it lands).
  useEffect(() => {
    const reload = (e: Event) => {
      if (e instanceof StorageEvent && e.key !== STORE) return;
      const saved = loadEntries();
      setEntries((now) => {
        const merged = mergeChats(now, saved);
        return sameChat(merged, now) ? now : merged;
      });
    };
    window.addEventListener(CHAT_SYNC_EVENT, reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener(CHAT_SYNC_EVENT, reload);
      window.removeEventListener("storage", reload);
    };
  }, []);

  async function send(text: string, img?: string) {
    const prompt = text.trim() || (img ? "What can you tell from this screenshot? Save anything about my character." : "");
    if (!prompt || busy) return;
    const history: Message[] = entries
      .filter((e) => !e.error && !e.cleared)
      .slice(-HISTORY)
      .map((e) => ({ role: e.role, content: e.text + (e.hadImage ? " [screenshot]" : "") }) as Message);
    const content: string | ContentPart[] = img ? [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: img } }] : prompt;
    setEntries((es) => [...es, stampEntry<Entry>({ role: "user", text: prompt, hadImage: !!img })]);
    setInput("");
    setImage(undefined);
    setBusy("Thinking");
    abort.current = new AbortController();
    try {
      const turn = await ask(history, { role: "user", content }, setBusy, abort.current.signal);
      setEntries((es) => [...es, stampEntry<Entry>({ role: "assistant", text: turn.text, cards: relevantCards(turn.text, turn.cards), cost: turn.cost })]);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setEntries((es) => [
          ...es,
          stampEntry<Entry>({ role: "assistant", text: e instanceof Error ? e.message : String(e), error: true, creditError: e instanceof CreditError }),
        ]);
      }
    } finally {
      setBusy(undefined);
    }
  }

  // A question asked before connecting gets its answer now.
  useEffect(() => {
    const pending = getPendingQuestion();
    if (!pending) return;
    setPendingQuestion(undefined);
    void send(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const on = (e: Event) => {
      const { text, image: img } = (e as CustomEvent<{ text: string; image?: string }>).detail;
      void send(text, img);
    };
    window.addEventListener("ec-chat-send", on);
    return () => window.removeEventListener("ec-chat-send", on);
  });

  useEffect(() => {
    const on = (e: Event) => {
      const img = (e as CustomEvent<{ image: string }>).detail?.image;
      if (img) {
        attachedFromOutside = undefined;
        setImage(img);
        // Ready for the player to say what they want to know about it.
        requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".chat-input textarea")?.focus());
      }
    };
    window.addEventListener("ec-chat-attach", on);
    return () => window.removeEventListener("ec-chat-attach", on);
  }, []);

  async function attach(file: File | undefined | null) {
    if (file && file.type.startsWith("image/")) setImage(await imageToDataUrl(file));
  }

  return (
    <section
      className="pane chat"
      aria-labelledby="chat-title"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void attach(e.dataTransfer.files[0]);
      }}
    >
      <div className="pane-head">
        <h2 className="pane-title" id="chat-title">
          <MessagesSquare aria-hidden="true" />
          Ask anything
        </h2>
        <div className="pane-tools">
          {shown.length > 0 && (
            <button className="icon-btn" onClick={() => setEntries([clearMarker()])} disabled={!!busy} aria-label="New chat" title="New chat">
              <SquarePen aria-hidden="true" />
            </button>
          )}
          <button className="icon-btn" onClick={() => setSettings((s) => !s)} aria-expanded={settings} aria-label="Chat settings" title="Chat settings">
            <Settings2 aria-hidden="true" />
          </button>
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label="Close the chat" title="Close">
              <X aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {settings && (
        <div className="chat-settings">
          <ModelPicker />
          <p className="chat-settings-note">
            {isFreeOnly() ? "Free models only. For paid models, disconnect and connect again with a spend cap. " : ""}
            {FREE_ALLOWANCE}
          </p>
          <button className="link" onClick={() => forgetKey()}>
            Disconnect
          </button>
        </div>
      )}
      <div className="chat-log" aria-live="polite">
        {shown.length === 0 && (
          <>
            <Greeting />
            <div className="chat-suggest" aria-label="Suggested questions">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </>
        )}
        {shown.map((e, i) => (
          <div key={e.id ?? i} className={`msg msg-${e.role}${e.error ? " msg-error" : ""}`}>
            {e.role === "assistant" && !e.error ? <Formatted text={e.text} /> : <p>{e.text}</p>}
            {e.creditError && (
              <p className="msg-meta">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    void pickFreeModel().then((id) =>
                      setEntries((es) =>
                        es.map((entry) =>
                          entry.id === e.id ? { ...entry, error: false, creditError: false, text: `Switched to free model (${id}). Send your message again.` } : entry,
                        ),
                      ),
                    )
                  }
                >
                  Switch to a free model
                </button>
              </p>
            )}
            {e.hadImage && <p className="msg-meta">with a screenshot</p>}
            {e.cards && <CardList cards={e.cards} />}
            {e.cost ? <p className="msg-meta">cost ${e.cost < 0.001 ? e.cost.toFixed(5) : e.cost.toFixed(4)}</p> : null}
          </div>
        ))}
        {busy && (
          <div className="msg msg-assistant msg-busy">
            <p>{busy}…</p>
            <button className="link" onClick={() => abort.current?.abort()}>
              Stop
            </button>
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input, image);
        }}
      >
        {image && (
          <div className="chat-attached">
            <img src={image} alt="Screenshot to send" />
            <button type="button" className="link" onClick={() => setImage(undefined)}>
              Remove
            </button>
          </div>
        )}
        {image && !readsImagesNow && (
          <p className="chat-attached-warn" role="alert">
            The chosen model can't read pictures. Pick one marked "images" in chat settings (the gear), or it will only see your words.
          </p>
        )}
        <div className="composer">
        <button type="button" className="icon-btn" onClick={() => fileInput.current?.click()} aria-label="Attach a screenshot" title="Attach a screenshot">
          <ImagePlus aria-hidden="true" />
        </button>
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => void attach(e.target.files?.[0])} />
        <textarea
          rows={1}
          value={input}
          placeholder="Ask Exile Companion…"
          aria-label="Message"
          onChange={(e) => setInput(e.target.value)}
          onPaste={(e) => {
            const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
            if (file) {
              e.preventDefault();
              void attach(file);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input, image);
            }
          }}
        />
        <button className="icon-btn send" disabled={!!busy || (!input.trim() && !image)} aria-label="Send" title="Send (Enter)">
          <SendHorizontal aria-hidden="true" />
        </button>
        </div>
      </form>
    </section>
  );
}
