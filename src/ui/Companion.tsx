import { Bug, Gem, MessagesSquare, Network, Pencil, Swords, X, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { describe, useCharacter } from "../character/store.ts";
import { lastShot, OVERLAY_SHOT_EVENT, readShot, useOverlayApp, type ShotDetail } from "../overlay/app.ts";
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
        <button type="button" className="overlay-change overlay-report" onClick={() => setReportOpen(true)} aria-label="Report a bug" title="Report a bug">
          <Bug size={13} aria-hidden="true" />
        </button>
      </footer>
      <ReportBug open={reportOpen} onClose={() => setReportOpen(false)} where="overlay" />
    </div>
  );
}
