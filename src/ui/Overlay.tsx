import { Bug, PanelsTopLeft, Pencil, X } from "lucide-react";
import { LevelNudge } from "./LevelNudge.tsx";
import { OverlayUpdate } from "./OverlayUpdate.tsx";
import { useEffect, useState } from "react";
import { describe, useCharacter } from "../character/store.ts";
import { invokeOverlay, useOverlayApp } from "../overlay/app.ts";
import { CharacterCard } from "./CharacterCard.tsx";
import { ConnectCard } from "./ConnectCard.tsx";
import { ReportBug } from "./ReportBug.tsx";
import { LootPanel, OVERLAY_ITEM_EVENT } from "./LootPanel.tsx";
import { useConnected } from "./useAi.ts";

/**
 * The page the Windows overlay shows (#/overlay): Tooltip First compact Loot window matching
 * docs/design/overlay.jpg. Items arrive from the tray app's hotkey, which is changed here.
 */
export function Overlay({ connectError }: { connectError?: string }) {
  const connected = useConnected();
  const character = useCharacter();
  const app = useOverlayApp();
  const { capture, setCapture, listen, hide } = app;
  const [reportOpen, setReportOpen] = useState(false);
  const [hasItem, setHasItem] = useState(() => /[?&]sample=(currency|unique)\b/i.test(window.location.hash + window.location.search));

  useEffect(() => {
    const onItem = () => {
      setHasItem(true);
      setCapture({ listening: false });
    };
    window.addEventListener(OVERLAY_ITEM_EVENT, onItem);
    document.documentElement.classList.add("is-overlay");
    return () => {
      window.removeEventListener(OVERLAY_ITEM_EVENT, onItem);
      document.documentElement.classList.remove("is-overlay");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hotkeyLabel = app.itemHotkey;

  return (
    <div className="overlay">
      <header className="overlay-head">
        <div className="overlay-brand">
          <img className="brand-mark" src="/mark-64.png" alt="" width="28" height="28" />
            <span className="brand-name">Exile Companion</span>
          <span className="brand-badge">POE 2</span>
        </div>
        <div className="overlay-close">
          <span className="overlay-esc">Esc to hide</span>
          <button type="button" className="icon-btn" onClick={hide} aria-label="Hide overlay">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="overlay-body">
        {capture.listening ? (
          <section className="pane overlay-listen" aria-live="polite">
            <div className="pane-body">
              <h2>Press your new hotkey</h2>
              <p>
                A key with Ctrl, Alt or Shift (like Ctrl+Shift+D), an F key, or a mouse button (middle, mouse 4 or 5).
              </p>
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
        ) : (
          <>
            {!hasItem && (
              <section className="pane overlay-idle">
                <div className="pane-body">
                  <p className="overlay-hint">
                    Hover an item in game and press <kbd>{hotkeyLabel}</kbd>.
                  </p>
                </div>
              </section>
            )}
            {capture.message && (
              <p className="overlay-saved" role="status">
                {capture.message}
              </p>
            )}
            {app.itemError && (
              <p className="paste-error" role="alert">
                {app.itemError}{" "}
                <button type="button" className="link" onClick={() => void listen(true, "item")}>
                  Pick another hotkey
                </button>
              </p>
            )}
            <LevelNudge />
            <LootPanel compact />
            {!connected && <ConnectCard error={connectError} verdictsOnly />}
            <details className="overlay-char">
              <summary>{describe(character) === "Not known yet." ? "Character details" : `For: ${describe(character).split("\n")[0]}`}</summary>
              <CharacterCard />
            </details>
          </>
        )}
      </div>

      <footer className="overlay-foot">
        <span className="overlay-keys">
          Hotkey <kbd>{hotkeyLabel}</kbd>
        </span>
        <button type="button" className="overlay-change" onClick={() => void listen(true, "item")}>
          Change
          <Pencil size={13} aria-hidden="true" />
        </button>
        {app.hasCompanion && (
          <button
            type="button"
            className="overlay-change"
            onClick={() => void invokeOverlay("show_companion").catch(() => {})}
            title={`Chat, build, tree and loot in one window (${app.companionHotkey})`}
          >
            <PanelsTopLeft size={13} aria-hidden="true" />
            Companion
          </button>
        )}
        <OverlayUpdate update={app.update} />
        <button type="button" className="overlay-change overlay-report" onClick={() => setReportOpen(true)}>
          <Bug size={13} aria-hidden="true" />
          Report a bug
        </button>
      </footer>
      <ReportBug open={reportOpen} onClose={() => setReportOpen(false)} where="overlay" />
    </div>
  );
}
