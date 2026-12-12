// Talking to the Windows overlay app (overlay/src-tauri) from its two windows: the item window
// (#/overlay) and the companion window (#/companion). Both pages are the live site; the app tells
// them things with window events and they call it with `invoke`.
import { useEffect, useState } from "react";
import { hotkeyFromKey, hotkeyFromMouse } from "./hotkey.ts";

/** The overlay app tells the page its hotkeys with this event. */
export const OVERLAY_INFO_EVENT = "ec-overlay-info";
/** …and how recording a new one is going. */
export const OVERLAY_CAPTURE_EVENT = "ec-overlay-capture";
/** …and a screenshot of the game, from the screenshot hotkey (companion window only). */
export const OVERLAY_SHOT_EVENT = "ec-overlay-shot";
/** …and a level-up read from the game's log (companion window only). */
export const OVERLAY_LEVEL_EVENT = "ec-overlay-level";
/** What the game's log says about the character being played: passives, area (D22). */
export const OVERLAY_PROGRESS_EVENT = "ec-overlay-progress";

/**
 * The item hotkey copies the hovered item; the companion hotkey shows or hides the companion
 * window; the screenshot hotkey sends a picture of the game to the companion's chat.
 */
export type HotkeyKind = "item" | "companion" | "shot";
export type OverlayInfo = {
  hotkey?: string;
  companionHotkey?: string;
  /** Only from overlay 0.4 on. */
  shotHotkey?: string;
  /** Why a saved hotkey doesn't work right now (another program holds it), if it doesn't. */
  itemError?: string | null;
  companionError?: string | null;
  shotError?: string | null;
  /** The game log the overlay reads level-ups from; null while not found. Missing before 0.5. */
  levelLog?: string | null;
  /** The overlay's own version (0.6 on), and a newer one it found on GitHub, if any (D21). */
  version?: string;
  update?: string | null;
};

export type LevelDetail = { name: string; class: string; level: number; at?: number };

/** A level-up the page should apply: well formed, and not an old one sent again (a reloaded page). */
export function readLevel(d: LevelDetail | undefined, now = Date.now(), maxAgeMs = 10 * 60_000): LevelDetail | undefined {
  if (!d || typeof d.name !== "string" || !d.name || typeof d.class !== "string" || !Number.isInteger(d.level) || d.level < 1 || d.level > 100) return undefined;
  if (d.at !== undefined && now - d.at > maxAgeMs) return undefined;
  return d;
}

/** What the screenshot hotkey sent: a JPEG data address, or why there's no picture. `at` is when (ms). */
export type ShotDetail = { image?: string; error?: string; at?: number };

/**
 * A screenshot the page should use now, or undefined. One kept from before the page listened
 * counts only if it's fresh, so reloading the window doesn't attach an old picture again.
 */
export function readShot(detail: ShotDetail | undefined, now = Date.now(), maxAgeMs = 15_000): { image: string } | { error: string } | undefined {
  if (!detail || (detail.at !== undefined && now - detail.at > maxAgeMs)) return undefined;
  if (typeof detail.image === "string" && detail.image.startsWith("data:image/")) return { image: detail.image };
  if (detail.error) return { error: detail.error };
  return undefined;
}

/** The latest screenshot the overlay sent, if it's fresh. */
export const lastShot = () => readShot(sent<ShotDetail>(OVERLAY_SHOT_EVENT));
export type Capture = { listening: boolean; which?: HotkeyKind; message?: string | null };

export const DEFAULT_ITEM_HOTKEY = "Ctrl+Shift+D";
export const DEFAULT_COMPANION_HOTKEY = "Ctrl+Shift+E";
export const DEFAULT_SHOT_HOTKEY = "Ctrl+Shift+S";

/** The latest detail the overlay app sent for an event, if it came before the page listened. */
function sent<T>(name: string): T | undefined {
  return (window as { __ecOverlay?: Record<string, T> }).__ecOverlay?.[name];
}

/** Which overlay window this page is in ("overlay" or "companion"), if any. Set by the app before the page loads. */
export function overlayWindow(): string | undefined {
  return (window as { __ecWindow?: string }).__ecWindow;
}

/** Calls the overlay app (only works inside it, on the allowed sites). */
export async function invokeOverlay(cmd: string, args?: Record<string, unknown>) {
  const tauri = (window as { __TAURI_INTERNALS__?: { invoke: (c: string, a?: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__;
  if (!tauri) throw new Error("This only works in the overlay app.");
  return tauri.invoke(cmd, args);
}

/** "Ctrl+Mouse4" reads as "Ctrl+Mouse 4". */
export const showHotkey = (hotkey: string) => hotkey.replace(/Mouse(\d)/, "Mouse $1").replace("MiddleMouse", "Middle mouse");

/**
 * The overlay app's hotkeys and recording a new one. While listening, the next key combination or
 * mouse button pressed in this window becomes that hotkey (the app checks and saves it).
 */
export function useOverlayApp() {
  const [info, setInfo] = useState<OverlayInfo | undefined>(() => sent<OverlayInfo>(OVERLAY_INFO_EVENT));
  const [capture, setCapture] = useState<Capture>({ listening: false });

  useEffect(() => {
    const onInfo = (e: Event) => setInfo((e as CustomEvent<OverlayInfo>).detail ?? {});
    const onCapture = (e: Event) => setCapture((e as CustomEvent<Capture>).detail ?? { listening: false });
    window.addEventListener(OVERLAY_INFO_EVENT, onInfo);
    window.addEventListener(OVERLAY_CAPTURE_EVENT, onCapture);
    return () => {
      window.removeEventListener(OVERLAY_INFO_EVENT, onInfo);
      window.removeEventListener(OVERLAY_CAPTURE_EVENT, onCapture);
    };
  }, []);

  const listen = (on: boolean, which: HotkeyKind = "item") =>
    invokeOverlay("listen_for_hotkey", { listen: on, which }).catch((e: unknown) =>
      setCapture({ listening: false, message: `Couldn't reach the overlay app: ${e instanceof Error ? e.message : String(e)}` }),
    );

  useEffect(() => {
    if (!capture.listening) return;
    const which = capture.which ?? "item";
    const choose = (hotkey: string) =>
      invokeOverlay("set_hotkey", { hotkey, which }).catch((e: unknown) => setCapture({ listening: true, which, message: String(e) }));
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
      e.preventDefault();
      if (e.type === "mousedown") void choose(hotkey);
    };
    window.addEventListener("keydown", onKey, true);
    for (const type of ["mousedown", "mouseup", "auxclick"]) window.addEventListener(type, onMouse as EventListener, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      for (const type of ["mousedown", "mouseup", "auxclick"]) window.removeEventListener(type, onMouse as EventListener, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capture.listening, capture.which]);

  return {
    itemHotkey: showHotkey(info?.hotkey ?? DEFAULT_ITEM_HOTKEY),
    companionHotkey: showHotkey(info?.companionHotkey ?? DEFAULT_COMPANION_HOTKEY),
    itemError: info?.itemError ?? undefined,
    companionError: info?.companionError ?? undefined,
    shotHotkey: showHotkey(info?.shotHotkey ?? DEFAULT_SHOT_HOTKEY),
    shotError: info?.shotError ?? undefined,
    /** Older overlay apps (0.2) don't have a companion window. */
    hasCompanion: !!info?.companionHotkey,
    /** …and before 0.4, no screenshot hotkey. */
    hasShot: !!info?.shotHotkey,
    /** …and before 0.5, no level-ups. */
    hasLevels: !!info && "levelLog" in info,
    levelLog: info?.levelLog ?? undefined,
    version: info?.version,
    update: info?.update ?? undefined,
    capture,
    setCapture,
    listen,
    hide: () => void invokeOverlay("hide_overlay").catch(() => {}),
  };
}
