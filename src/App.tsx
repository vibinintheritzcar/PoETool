import { HelpCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { finishConnectIfReturning } from "./ai/openrouter.ts";
import { getSelectedLeague, leagueOptions, loadLeagues, onLeagueChange, resolvePriceLeague, setSelectedLeague, type Leagues } from "./data/prices.ts";
import { TABS, tabFromHash, type TabId } from "./tabs.ts";
import { AscendanciesPanel } from "./ui/AscendanciesPanel.tsx";
import { BuildPanel } from "./ui/BuildPanel.tsx";
import { CharacterCard } from "./ui/CharacterCard.tsx";
import { Chat } from "./ui/Chat.tsx";
import { ConnectCard } from "./ui/ConnectCard.tsx";
import { Gallery } from "./ui/Gallery.tsx";
import { LootPanel } from "./ui/LootPanel.tsx";
import { Overlay } from "./ui/Overlay.tsx";
import { TonightPanel } from "./ui/TonightPanel.tsx";
import { isTourDone, Tour } from "./ui/Tour.tsx";
import { useConnected } from "./ui/useAi.ts";

const isGallery = () => window.location.hash === "#/gallery";
const isOverlay = () => window.location.hash === "#/overlay" || window.location.hash.startsWith("#/overlay?");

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
  const [connectError, setConnectError] = useState<string>();
  const [tourOpen, setTourOpen] = useState(() => !isGallery() && !isTourDone());
  const connected = useConnected();

  useEffect(() => {
    const onHash = () => {
      setActive(tabFromHash(window.location.hash));
      setGallery(isGallery());
      setOverlay(isOverlay());
    };
    window.addEventListener("hashchange", onHash);
    finishConnectIfReturning().catch((e: Error) => setConnectError(e.message));
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const tab = TABS.find((t) => t.id === active)!;
  if (overlay) return <Overlay connectError={connectError} />;

  return (
    <div className="shell">
      <header className="top">
        <div className="top-inner">
          <a className="brand" href="#/loot">
            <span className="brand-name">Exile Companion</span>
            <span className="brand-badge">POE 2</span>
          </a>
          <nav className="tabs" aria-label="Parts">
            {TABS.map((t) => (
              <a key={t.id} href={`#/${t.id}`} className="tab" aria-current={t.id === active && !gallery ? "page" : undefined}>
                {t.label}
              </a>
            ))}
          </nav>
          <div className="top-right">
            <LeagueStatus />
            {!gallery && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => setTourOpen(true)}
                aria-label="Quick tour"
                title="Quick tour"
              >
                <HelpCircle size={17} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      {gallery ? (
        <main>
          <Gallery />
        </main>
      ) : (
        <div className="layout">
          <main className="main" aria-labelledby="page-title">
            <h1 id="page-title" className="sr-only">
              {tab.question}
            </h1>
            {tab.id === "loot" ? (
              <LootPanel />
            ) : tab.id === "build" ? (
              <BuildPanel />
            ) : tab.id === "ascendancies" ? (
              <AscendanciesPanel />
            ) : (
              <TonightPanel />
            )}
          </main>
          <aside className="side" aria-label="Your character and the chat">
            <CharacterCard />
            {connected ? <Chat /> : <ConnectCard error={connectError} />}
          </aside>
        </div>
      )}

      <footer className="foot">
        Made for our guild. Not affiliated with or endorsed by Grinding Gear Games. Prices from poe.ninja; game data from RePoE.
      </footer>
      <Tour open={tourOpen && !gallery} onClose={() => setTourOpen(false)} />
    </div>
  );
}
