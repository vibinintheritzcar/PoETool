import { useEffect, useState } from "react";
import { describe, useCharacter } from "../character/store.ts";
import { CharacterCard } from "./CharacterCard.tsx";
import { ConnectCard } from "./ConnectCard.tsx";
import { LootPanel, OVERLAY_ITEM_EVENT } from "./LootPanel.tsx";
import { hotkeyFromKey, hotkeyFromMouse } from "../overlay/hotkey.ts";
import { useConnected } from "./useAi.ts";

/** The overlay app tells the page its hotkey with this event (see overlay/src-tauri). */
export const OVERLAY_INFO_EVENT = "ec-overlay-info";
/** …and how recording a new one is going. */
export const OVERLAY_CAPTURE_EVENT = "ec-overlay-capture";

type Info = { hotkey?: string };
type Capture = { listening: boolean; message?: string | null };

/** The latest detail the overlay app sent for an event, if it came before the page listened. */
function sent<T>(name: string): T | undefined {
  return (window as { __ecOverlay?: Record<string, T> }).__ecOverlay?.[name];
}

/** Calls the overlay app (only works inside it, on the allowed sites). */
async function invoke(cmd: string, args?: Record<string, unknown>) {
  const tauri = (window as { __TAURI_INTERNALS__?: { invoke: (c: string, a?: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__;
  if (!tauri) throw new Error("This only works in the overlay app.");
  await tauri.invoke(cmd, args);
}

/** "Ctrl+Mouse4" reads as "Ctrl+Mouse 4". */
const show = (hotkey: string) => hotkey.replace(/Mouse(\d)/, "Mouse $1").replace("MiddleMouse", "Middle mouse");

/**
 * The page the Windows overlay shows (#/overlay): the Loot answer for the item under the cursor,
 * compact enough for a small always-on-top window. Items arrive from the tray app's hotkey, which
 * is changed here: press Change, then the keys or mouse button you want.
 */
export function Overlay({ connectError }: { connectError?: string }) {
  const connected = useConnected();
  const character = useCharacter();
  const [info, setInfo] = useState<Info | undefined>(() => sent<Info>(OVERLAY_INFO_EVENT));
  const [capture, setCapture] = useState<Capture>({ listening: false });
  const [hasItem, setHasItem] = useState(false);

  useEffect(() => {
    const onInfo = (e: Event) => setInfo((e as CustomEvent<Info>).detail ?? {});
    const onCapture = (e: Event) => setCapture((e as CustomEvent<Capture>).detail ?? { listening: false });
    const onItem = () => {
      setHasItem(true);
      setCapture({ listening: false });
    };
    window.addEventListener(OVERLAY_INFO_EVENT, onInfo);
    window.addEventListener(OVERLAY_CAPTURE_EVENT, onCapture);
    window.addEventListener(OVERLAY_ITEM_EVENT, onItem);
    document.documentElement.classList.add("is-overlay");
    return () => {
      window.removeEventListener(OVERLAY_INFO_EVENT, onInfo);
      window.removeEventListener(OVERLAY_CAPTURE_EVENT, onCapture);
      window.removeEventListener(OVERLAY_ITEM_EVENT, onItem);
      document.documentElement.classList.remove("is-overlay");
    };
  }, []);

  const listen = (on: boolean) =>
    invoke("listen_for_hotkey", { listen: on }).catch((e: unknown) =>
      setCapture({ listening: false, message: `Couldn't reach the overlay app: ${e instanceof Error ? e.message : String(e)}` }),
    );

  // While listening, the next key combination or mouse button pressed in this window is the new hotkey.
  useEffect(() => {
    if (!capture.listening) return;
    const choose = (hotkey: string) =>
      invoke("set_hotkey", { hotkey }).catch((e: unknown) => setCapture({ listening: true, message: String(e) }));
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === "Escape") return void listen(false);
      const hotkey = hotkeyFromKey(e);
      if (hotkey) void choose(hotkey);
    };
    const onMouse = (e: MouseEvent) => {
      const hotkey = hotkeyFromMouse(e);
      if (!hotkey) return;
      e.preventDefault(); // the back and forward buttons would otherwise navigate the page
      if (e.type === "mousedown") void choose(hotkey);
    };
    window.addEventListener("keydown", onKey, true);
    for (const type of ["mousedown", "mouseup", "auxclick"]) window.addEventListener(type, onMouse as EventListener, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      for (const type of ["mousedown", "mouseup", "auxclick"]) window.removeEventListener(type, onMouse as EventListener, true);
    };
  }, [capture.listening]);

  if (capture.listening) {
    return (
      <div className="overlay">
        <section className="overlay-listen" aria-live="polite">
          <h2>Press your new hotkey</h2>
          <p>
            A key with Ctrl, Alt or Shift (like Ctrl+Shift+D), an F key, or a mouse button: middle, or a side button (mouse 4
            or 5), with or without Ctrl, Alt or Shift.
          </p>
          {capture.message && (
            <p className="overlay-listen-note" role="alert">
              {capture.message}
            </p>
          )}
          <button type="button" className="btn" onClick={() => void listen(false)}>
            Cancel (Esc)
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="overlay">
      {!hasItem && (
        <p className="overlay-hint">
          In game, hover an item and press <kbd>{info?.hotkey ? show(info.hotkey) : "your overlay hotkey"}</kbd>. Its price and trade
          link show here{connected ? ", with a verdict for your character" : ""}.
        </p>
      )}
      {capture.message && (
        <p className="overlay-saved" role="status">
          {capture.message}
        </p>
      )}
      <LootPanel compact />
      {!connected && <ConnectCard error={connectError} verdictsOnly />}
      <details className="overlay-char">
        <summary>{describe(character) === "Not known yet." ? "Tell it about your character" : `For: ${describe(character).split("\n")[0]}`}</summary>
        <CharacterCard />
      </details>
      {info?.hotkey && (
        <p className="overlay-keys">
          Hotkey <kbd>{show(info.hotkey)}</kbd>
          <button type="button" className="link" onClick={() => void listen(true)}>
            Change
          </button>
        </p>
      )}
      <a className="overlay-full" href="https://poe2.ritzcar.dev/" target="_blank" rel="noreferrer">
        Open the full app ↗
      </a>
    </div>
  );
}
