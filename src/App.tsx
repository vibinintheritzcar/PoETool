import { useEffect, useState } from "react";
import { finishConnectIfReturning } from "./ai/openrouter.ts";
import { loadLeagues, type Leagues } from "./data/prices.ts";
import { TABS, tabFromHash, type TabId } from "./tabs.ts";
import { AscendanciesPanel } from "./ui/AscendanciesPanel.tsx";
import { BuildPanel } from "./ui/BuildPanel.tsx";
import { CharacterCard } from "./ui/CharacterCard.tsx";
import { Chat } from "./ui/Chat.tsx";
import { ConnectCard } from "./ui/ConnectCard.tsx";
import { Gallery } from "./ui/Gallery.tsx";
import { LootPanel } from "./ui/LootPanel.tsx";
import { TonightPanel } from "./ui/TonightPanel.tsx";
import { useConnected } from "./ui/useAi.ts";

const isGallery = () => window.location.hash === "#/gallery";

/** Which league prices come from: the running league, or the last one between leagues. */
function LeagueStatus() {
  const [leagues, setLeagues] = useState<Leagues>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadLeagues()
      .then(setLeagues)
      .catch(() => setFailed(true));
  }, []);
  const label = leagues ? (leagues.current ?? (leagues.last ? `${leagues.last} · last league` : leagues.standard)) : failed ? "Prices offline" : "Loading prices";
  const dot = leagues ? (leagues.current ? "dot-live" : "dot-old") : failed ? "" : "dot-busy";
  return (
    <p className="status" title="Prices come from poe.ninja for this league">
      <span className={`dot ${dot}`} aria-hidden="true" />
      <span className="status-text">{label}</span>
      <span className="status-short">{leagues ? (leagues.current ? "Live prices" : "Last league") : failed ? "Offline" : ""}</span>
    </p>
  );
}

export function App() {
  const [active, setActive] = useState<TabId>(() => tabFromHash(window.location.hash));
  const [gallery, setGallery] = useState(isGallery);
  const [connectError, setConnectError] = useState<string>();
  const connected = useConnected();

  useEffect(() => {
    const onHash = () => {
      setActive(tabFromHash(window.location.hash));
      setGallery(isGallery());
    };
    window.addEventListener("hashchange", onHash);
    finishConnectIfReturning().catch((e: Error) => setConnectError(e.message));
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const tab = TABS.find((t) => t.id === active)!;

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
          <LeagueStatus />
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
    </div>
  );
}
