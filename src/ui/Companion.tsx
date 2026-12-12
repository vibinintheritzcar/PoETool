import { Bug, Gem, MessagesSquare, Network, Pencil, Swords, X, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { describe, useCharacter } from "../character/store.ts";
import { applyGameProgress } from "./gameProgress.ts";
import { invokeOverlay, lastShot, OVERLAY_LEVEL_EVENT, OVERLAY_PROGRESS_EVENT, OVERLAY_SHOT_EVENT, readLevel, readShot, useOverlayApp, type LevelDetail, type ShotDetail } from "../overlay/app.ts";
import { getCharacter, updateCharacter } from "../character/store.ts";
import { cardChange } from "../tree/levelNudge.ts";
import { LevelNudge, noteLogLevel } from "./LevelNudge.tsx";
import { OverlayUpdate } from "./OverlayUpdate.tsx";
import { BuildPanel } from "./BuildPanel.tsx";
import { CharacterCard } from "./CharacterCard.tsx";
import { attachToChat, Chat } from "./Chat.tsx";
import { ConnectCard } from "./ConnectCard.tsx";
import { LootPanel } from "./LootPanel.tsx";
import { ReportBug } from "./ReportBug.tsx";
import { TreePanel } from "./TreePanel.tsx";
import { companionTabFromHash, isCompanionHash, type CompanionTab } from "./companionRoute.ts";
import { useConnected } from "./useAi.ts";

const TABS: { id: CompanionTab; label: string; icon: LucideIcon }[] = [
  { id: "chat", label: "Ask", icon: MessagesSquare },
  { id: "build", label: "Build", icon: Swords },
  { id: "tree", label: "Tree", icon: Network },
  { id: "loot", label: "Loot", icon: Gem },
];

/**
 * The page the overlay app's companion window shows (#/companion): the full app squeezed into a
 * narrow window beside the game, with Ask anything, the Build guide, the passive tree and Loot.
 * Data syncs with the item window and a linked browser tab through the overlay's bridge.
 */
export function Companion({ connectError }: { connectError?: string }) {
  const connected = useConnected();
  const character = useCharacter();
  const app = useOverlayApp();
  const { capture, listen, hide } = app;
  const [tab, setTab] = useState<CompanionTab>(() => companionTabFromHash(window.location.hash));
  const [reportOpen, setReportOpen] = useState(false);
  const [shotError, setShotError] = useState<string>();
  // A level-up of another character than the card's (the player is on an alt).
  const [alt, setAlt] = useState<LevelDetail>();

  // Level-ups from the game's log: the card follows them, and the nudge shows (LevelNudge).
  useEffect(() => {
    const seen = (window as { __ecOverlay?: Record<string, LevelDetail> }).__ecOverlay?.[OVERLAY_LEVEL_EVENT];
    const take = (d: LevelDetail | undefined) => {
      const up = readLevel(d);
      if (!up) return;
      const card = getCharacter();
      const { change, other } = cardChange(card, up);
      if (other) return setAlt(up);
      setAlt(undefined);
      if (change && (change.level !== card.level || change.name || change.class || change.ascendancy)) {
        noteLogLevel(up.level);
        updateCharacter(change);
      }
    };
    take(seen);
    const on = (e: Event) => take((e as CustomEvent<LevelDetail>).detail);
    window.addEventListener(OVERLAY_LEVEL_EVENT, on);
    return () => window.removeEventListener(OVERLAY_LEVEL_EVENT, on);
  }, []);

  // Passives, respecs and the area from the game's log (D22): guide ticks, the game's tree, "Where".
  useEffect(() => {
    const seen = (window as { __ecOverlay?: Record<string, unknown> }).__ecOverlay?.[OVERLAY_PROGRESS_EVENT];
    if (seen) void applyGameProgress(seen);
    const on = (e: Event) => void applyGameProgress((e as CustomEvent<unknown>).detail);
    window.addEventListener(OVERLAY_PROGRESS_EVENT, on);
    return () => window.removeEventListener(OVERLAY_PROGRESS_EVENT, on);
  }, []);

  // The screenshot hotkey: the picture goes into the chat's box, for the player to ask about.
  useEffect(() => {
    const take = (shot: ReturnType<typeof readShot>) => {
      if (!shot) return;
      if ("error" in shot) return setShotError(shot.error);
      setShotError(undefined);
      go("chat");
      attachToChat(shot.image);
    };
    take(lastShot());
    const on = (e: Event) => take(readShot((e as CustomEvent<ShotDetail>).detail));
    window.addEventListener(OVERLAY_SHOT_EVENT, on);
    return () => window.removeEventListener(OVERLAY_SHOT_EVENT, on);
  }, []);

  useEffect(() => {
    const onHash = () => {
      if (isCompanionHash(window.location.hash)) setTab(companionTabFromHash(window.location.hash));
    };
    // Anything sent to the chat (a gem's "Ask", the Loot verdict's question…) shows it.
    const toChat = () => go("chat");
    window.addEventListener("hashchange", onHash);
    window.addEventListener("ec-chat-send", toChat);
    window.addEventListener("ec-chat-open", toChat);
    document.documentElement.classList.add("is-companion");
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("ec-chat-send", toChat);
      window.removeEventListener("ec-chat-open", toChat);
      document.documentElement.classList.remove("is-companion");
    };
  }, []);

  function go(next: CompanionTab) {
    setTab(next);
    const hash = `#/companion/${next}`;
    if (window.location.hash !== hash) history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
  }

  const who = describe(character);

  return (
    <div className="companion">
      <header className="overlay-head companion-head">
        <div className="overlay-brand">
          <img className="brand-mark" src="/mark-64.png" alt="" width="24" height="24" />
          <span className="brand-name">Exile Companion</span>
          <span className="brand-badge">POE 2</span>
        </div>
        <div className="overlay-close">
          <span className="overlay-esc">{app.companionHotkey} or Esc hides</span>
          <button type="button" className="icon-btn" onClick={hide} aria-label="Hide the companion">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <nav className="companion-tabs" aria-label="Parts">
        {TABS.map((t) => (
          <button key={t.id} type="button" className="companion-tab" aria-current={t.id === tab ? "page" : undefined} onClick={() => go(t.id)}>
            <t.icon size={16} aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </nav>

      {capture.listening ? (
        <div className="companion-body">
          <section className="pane overlay-listen" aria-live="polite">
            <div className="pane-body">
              <h2>Press your new {capture.which === "shot" ? "screenshot" : capture.which === "companion" ? "companion" : "item"} hotkey</h2>
              <p>A key with Ctrl, Alt or Shift (like Ctrl+Shift+E), an F key, or a mouse button (middle, mouse 4 or 5).</p>
              {capture.message && (
                <p className="paste-error" role="alert">
                  {capture.message}
                </p>
              )}
              <button type="button" className="btn btn-sm" onClick={() => void listen(false)}>
                Cancel (Esc)
              </button>
            </div>
          </section>
        </div>
      ) : (
        <div className={`companion-body companion-${tab}`}>
          {capture.message && (
            <p className="overlay-saved" role="status">
              {capture.message}
            </p>
          )}
          {([
            ["companion", "companion", app.companionError],
            ["item", "item", app.itemError],
            ["shot", "screenshot", app.shotError],
          ] as const).map(
            ([which, name, error]) =>
              error && (
                <p key={which} className="paste-error companion-warn" role="alert">
                  {error}{" "}
                  <button type="button" className="link" onClick={() => void listen(true, which)}>
                    Pick another {name} hotkey
                  </button>
                </p>
              ),
          )}
          <LevelNudge asker onTree={() => go("tree")} />
          {alt && (
            <p className="overlay-saved" role="status">
              {alt.name} ({alt.class}) reached level {alt.level}. Your card is for {getCharacter().name}.{" "}
              <button
                type="button"
                className="link"
                onClick={() => {
                  updateCharacter({ name: alt.name, level: alt.level, class: "", ascendancy: "", ...cardChange({}, alt).change });
                  setAlt(undefined);
                }}
              >
                Switch the card to {alt.name}
              </button>
            </p>
          )}
          {app.hasLevels && !app.levelLog && <FindLog />}
          {shotError && (
            <p className="paste-error companion-warn" role="alert">
              {shotError}{" "}
              <button type="button" className="link" onClick={() => setShotError(undefined)}>
                OK
              </button>
            </p>
          )}
          {/* Chat and Loot stay mounted while hidden: the chat keeps its listener and history,
              and Loot keeps the last item. Build and Tree are drawn only when shown. */}
          <div className="companion-chat" hidden={tab !== "chat"}>
            {connected ? <Chat /> : <ConnectCard error={connectError} />}
          </div>
          <div hidden={tab !== "loot"}>
            <LootPanel />
          </div>
          {tab === "build" && (
            <>
              <details className="overlay-char companion-char">
                <summary>{who === "Not known yet." ? "Your character" : `For: ${who.split("\n")[0]}`}</summary>
                <CharacterCard />
              </details>
              <BuildPanel />
            </>
          )}
          {tab === "tree" && <TreePanel />}
        </div>
      )}

      <footer className="overlay-foot companion-foot">
        <span className="overlay-keys" title="Shows and hides this window">
          Companion <kbd>{app.companionHotkey}</kbd>
        </span>
        <button type="button" className="overlay-change" onClick={() => void listen(true, "companion")} aria-label="Change the companion hotkey">
          <Pencil size={13} aria-hidden="true" />
        </button>
        <span className="overlay-keys" title="Over an item in game: shows its Loot answer by the cursor">
          Item <kbd>{app.itemHotkey}</kbd>
        </span>
        <button type="button" className="overlay-change" onClick={() => void listen(true, "item")} aria-label="Change the item hotkey">
          <Pencil size={13} aria-hidden="true" />
        </button>
        {app.hasShot && (
          <>
            <span className="overlay-keys" title="In game: sends a picture of the screen to this chat">
              Screenshot <kbd>{app.shotHotkey}</kbd>
            </span>
            <button type="button" className="overlay-change" onClick={() => void listen(true, "shot")} aria-label="Change the screenshot hotkey">
              <Pencil size={13} aria-hidden="true" />
            </button>
          </>
        )}
        <OverlayUpdate update={app.update} />
        <button type="button" className="overlay-change overlay-report" onClick={() => setReportOpen(true)} aria-label="Report a bug" title="Report a bug">
          <Bug size={13} aria-hidden="true" />
        </button>
      </footer>
      <ReportBug open={reportOpen} onClose={() => setReportOpen(false)} where="overlay" />
    </div>
  );
}

/** Shown only when the overlay couldn't find the game's log on its own: the player names it. */
function FindLog() {
  const [path, setPath] = useState("");
  const [note, setNote] = useState<string>();
  return (
    <details className="find-log">
      <summary>Level-ups: start the game, or tell the overlay where it is</summary>
      <p>
        The overlay looks for the game's log (Client.txt) where Steam and the standalone client usually put it, and in the
        folder of the running game. If it still can't find it, paste where Path of Exile 2 is installed:
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          invokeOverlay("set_log_path", { path })
            .then((m) => setNote(String(m)))
            .catch((err: unknown) => setNote(String(err)));
        }}
      >
        <input value={path} onChange={(e) => setPath(e.target.value)} placeholder="D:\SteamLibrary\steamapps\common\Path of Exile 2" aria-label="Where Path of Exile 2 is installed" />
        <button type="submit" className="btn btn-sm" disabled={!path.trim()}>
          Use it
        </button>
      </form>
      {note && <p role="status">{note}</p>}
    </details>
  );
}
