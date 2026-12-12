import { Bug, HardDrive, HelpCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { finishConnectIfReturning } from "./ai/openrouter.ts";
import { getSelectedLeague, leagueOptions, loadLeagues, onLeagueChange, resolvePriceLeague, setSelectedLeague, type Leagues } from "./data/prices.ts";
import { BRIDGE_LINK_EVENT, isBridgeLinked, linkFromHash, startBridgeSync } from "./sync/bridge.ts";
import { applySyncPayload, readSyncFromHash, syncWouldReplace, type SyncPayload } from "./sync/code.ts";
import { DEFAULT_TAB, TABS, tabFromHash, tabHash, type TabId } from "./tabs.ts";
import { AscendanciesPanel } from "./ui/AscendanciesPanel.tsx";
import { BuildPanel } from "./ui/BuildPanel.tsx";
import { CharacterCard } from "./ui/CharacterCard.tsx";
import { ChatDock } from "./ui/ChatDock.tsx";
import { LevelNudge } from "./ui/LevelNudge.tsx";
import { ReportBug } from "./ui/ReportBug.tsx";
import { Gallery } from "./ui/Gallery.tsx";
import { LootPanel, OVERLAY_ITEM_EVENT } from "./ui/LootPanel.tsx";
import { Overlay } from "./ui/Overlay.tsx";
import { Companion } from "./ui/Companion.tsx";
import { companionHashFor, isCompanionHash } from "./ui/companionRoute.ts";
import { invokeOverlay, overlayWindow } from "./overlay/app.ts";
import { SyncConfirm, SyncModal } from "./ui/SyncModal.tsx";
import { TonightPanel } from "./ui/TonightPanel.tsx";
import { TreePanel } from "./ui/TreePanel.tsx";
import { isTourDone, Tour } from "./ui/Tour.tsx";
import { useConnected } from "./ui/useAi.ts";

const isGallery = () => window.location.hash === "#/gallery";
const isOverlay = () => window.location.hash === "#/overlay" || window.location.hash.startsWith("#/overlay?");
/** The overlay app's companion window, or #/companion opened in a browser (for development). */
const isCompanion = () => isCompanionHash(window.location.hash) || overlayWindow() === "companion";
/** Either window of the overlay app: they always sync with the bridge. */
const inOverlayApp = () => isOverlay() || isCompanion() || !!overlayWindow();

/**
 * In the companion window, a link to one of the full app's tabs (from a panel, or OpenRouter's
 * return) stays in the companion when it has that part, and opens in the browser otherwise.
 * Returns true if it moved the page.
 */
function keepInCompanion(): boolean {
  if (overlayWindow() !== "companion" || isCompanionHash(window.location.hash)) return false;
  const hash = window.location.hash;
  const next = companionHashFor(hash) ?? "#/companion";
  if (!companionHashFor(hash) && /^#\/[a-z]/.test(hash)) {
    void invokeOverlay("open_external", { url: `${window.location.origin}/${hash}` }).catch(() => {});
  }
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}${next}`);
  return true;
}

/** Which league prices come from: defaults to the running league (or last league), with a selector to switch. */
function LeagueStatus() {
  const [leagues, setLeagues] = useState<Leagues>();
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | undefined>(getSelectedLeague);
  useEffect(() => {
    loadLeagues()
      .then(setLeagues)
      .catch(() => setFailed(true));
    return onLeagueChange(() => setSelected(getSelectedLeague()));
  }, []);

  if (!leagues) {
    return (
      <p className="status" title="Prices come from poe.ninja for this league">
        <span className={`dot ${failed ? "" : "dot-busy"}`} aria-hidden="true" />
        <span className="status-text">{failed ? "Prices offline" : "Loading prices"}</span>
        <span className="status-short">{failed ? "Offline" : ""}</span>
      </p>
    );
  }

  const options = leagueOptions(leagues);
  const active = resolvePriceLeague(leagues, selected);
  const dot = active.lastLeague ? "dot-old" : "dot-live";

  return (
    <div className="status">
      <span className={`dot ${dot}`} aria-hidden="true" />
      <label className="sr-only" htmlFor="league-select">
        League for prices and trade links
      </label>
      <select
        id="league-select"
        className="league-select"
        value={active.league}
        onChange={(e) => setSelectedLeague(e.target.value)}
        title="League for poe.ninja prices and trade links"
      >
        {options.map((o) => (
          <option key={o.name} value={o.name}>
            {o.name}
            {o.last ? " · last league" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

export function App() {
  const [active, setActive] = useState<TabId>(() => tabFromHash(window.location.hash));
  const [gallery, setGallery] = useState(isGallery);
  const [overlay, setOverlay] = useState(isOverlay);
  const [companion, setCompanion] = useState(() => {
    keepInCompanion();
    return isCompanion();
  });
  const [connectError, setConnectError] = useState<string>();
  const [tourOpen, setTourOpen] = useState(() => !isGallery() && !inOverlayApp() && tabFromHash(window.location.hash) === DEFAULT_TAB && !isTourDone());
  const [bridgeOnline, setBridgeOnline] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [syncToast, setSyncToast] = useState(false);
  const [pendingSync, setPendingSync] = useState<{ payload: SyncPayload; changes: string[] }>();
  const applySync = async (payload: SyncPayload) => {
    if (await applySyncPayload(payload).catch(() => false)) {
      setSyncToast(true);
      window.setTimeout(() => setSyncToast(false), 3500);
    }
  };
  const connected = useConnected();

  useEffect(() => {
    const onHash = () => {
      keepInCompanion();
      setCompanion(isCompanion());
      setActive(tabFromHash(window.location.hash));
      setGallery(isGallery());
      setOverlay(isOverlay());
    };
    window.addEventListener("hashchange", onHash);
    finishConnectIfReturning()
      .catch((e: Error) => setConnectError(e.message))
      .finally(() => {
        // OpenRouter sends the player back to the site's root; the companion window stays the companion.
        if (keepInCompanion()) window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
    // A sync link that would overwrite anything here asks first; one that only fills in a fresh
    // device applies at once.
    const synced = readSyncFromHash();
    if (synced) {
      const changes = syncWouldReplace(synced);
      if (changes.length) setPendingSync({ payload: synced, changes });
      else void applySync(synced);
    }
    // The overlay window always syncs; a browser tab only once the player has linked it.
    linkFromHash();
    let stopBridge: (() => void) | undefined;
    const syncBridge = () => {
      const want = inOverlayApp() || isBridgeLinked();
      if (want && !stopBridge) {
        stopBridge = startBridgeSync({
          isOverlayWindow: inOverlayApp(),
          onStatus: setBridgeOnline,
          onItem: (text) => {
            if (tabFromHash(window.location.hash) !== "loot") {
              window.location.hash = "#/loot";
            }
            window.setTimeout(() => {
              window.dispatchEvent(new CustomEvent(OVERLAY_ITEM_EVENT, { detail: text }));
            }, 0);
          },
        });
      } else if (!want && stopBridge) {
        stopBridge();
        stopBridge = undefined;
        setBridgeOnline(false);
      }
    };
    syncBridge();
    window.addEventListener(BRIDGE_LINK_EVENT, syncBridge);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener(BRIDGE_LINK_EVENT, syncBridge);
      stopBridge?.();
    };
  }, []);

  const tab = TABS.find((t) => t.id === active)!;
  if (overlay) return <Overlay connectError={connectError} />;
  if (companion) return <Companion connectError={connectError} />;

  return (
    <div className="shell">
      <header className="top">
        <div className="top-inner">
          <a className="brand" href="#/build">
            <img className="brand-mark" src="/mark-64.png" alt="" width="28" height="28" />
            <span className="brand-name">Exile Companion</span>
            <span className="brand-badge">POE 2</span>
          </a>
          <nav className="tabs" aria-label="Parts">
            {TABS.map((t) => (
              <a key={t.id} href={tabHash(t)} className="tab" aria-current={t.id === active && !gallery ? "page" : undefined}>
                {t.label}
              </a>
            ))}
          </nav>
          <div className="top-right">
            {bridgeOnline && (
              <span
                className="bridge-pill"
                title="Desktop companion connected: items you hotkey and your character details sync automatically"
              >
                <span className="dot dot-live" aria-hidden="true" />
                Companion
              </span>
            )}
            <LeagueStatus />
            {!gallery && (
              <>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSyncOpen(true)}
                  aria-label="Save and sync"
                  title="Save a backup, or open on your phone"
                >
                  <HardDrive size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setReportOpen(true)}
                  aria-label="Report a bug"
                  title="Report a bug"
                >
                  <Bug size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setTourOpen(true)}
                  aria-label="Quick tour"
                  title="Quick tour"
                >
                  <HelpCircle size={17} aria-hidden="true" />
                </button>
              </>
            )}
            <a
              className="icon-btn hide-phone"
              href="https://github.com/vibinintheritzcar/PoETool"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub repository"
              title="View on GitHub"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-2.451 0-1.088.39-1.979 1.029-2.675-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.696 1.028 1.587 1.028 2.675 0 1.342-2.339 2.195-4.566 2.443.359.31.678.921.678 1.856 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
            </a>
          </div>
        </div>
      </header>

      {gallery ? (
        <main>
          <Gallery />
        </main>
      ) : (
        <div className={`layout${tab.id === "tree" ? " layout-wide" : ""}`}>
          <main className="main" aria-labelledby="page-title">
            <LevelNudge onTree={() => (window.location.hash = "#/tree")} />
            <h1 id="page-title" className="sr-only">
              {tab.question}
            </h1>
            {tab.id === "loot" ? (
              <LootPanel />
            ) : tab.id === "build" ? (
              <BuildPanel />
            ) : tab.id === "tree" ? (
              <TreePanel />
            ) : tab.id === "ascendancies" ? (
              <AscendanciesPanel />
            ) : (
              <TonightPanel />
            )}
          </main>
          {tab.id !== "tree" && (
            <aside className="side" aria-label="Your character">
              <CharacterCard />
            </aside>
          )}
        </div>
      )}

      <footer className="foot">
        Not affiliated with or endorsed by Grinding Gear Games. Prices from poe.ninja; game data from RePoE; passive tree from GGG.
      </footer>
      {!gallery && <ChatDock connected={connected} connectError={connectError} />}
      <Tour open={tourOpen && !gallery} onClose={() => setTourOpen(false)} />
      <SyncModal open={syncOpen && !gallery} onClose={() => setSyncOpen(false)} />
      <ReportBug open={reportOpen} onClose={() => setReportOpen(false)} where="web" />
      {pendingSync && (
        <SyncConfirm
          changes={pendingSync.changes}
          onUse={() => {
            void applySync(pendingSync.payload);
            setPendingSync(undefined);
          }}
          onKeep={() => setPendingSync(undefined)}
        />
      )}
      {syncToast && (
        <div className="sync-toast" role="status">
          Setup synced from link
        </div>
      )}
    </div>
  );
}
