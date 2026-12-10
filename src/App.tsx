import { useEffect, useState } from "react";
import { finishConnectIfReturning } from "./ai/openrouter.ts";
import { STATUS_LABEL, TABS, tabFromHash, type TabId } from "./tabs.ts";
import { BuildPanel } from "./ui/BuildPanel.tsx";
import { CharacterCard } from "./ui/CharacterCard.tsx";
import { Chat } from "./ui/Chat.tsx";
import { ConnectCard } from "./ui/ConnectCard.tsx";
import { Gallery } from "./ui/Gallery.tsx";
import { LootPanel } from "./ui/LootPanel.tsx";
import { Overlay } from "./ui/Overlay.tsx";
import { TonightPanel } from "./ui/TonightPanel.tsx";
import { useConnected } from "./ui/useAi.ts";

const isGallery = () => window.location.hash === "#/gallery";
const isOverlay = () => window.location.hash === "#/overlay";

export function App() {
  const [active, setActive] = useState<TabId>(() => tabFromHash(window.location.hash));
  const [gallery, setGallery] = useState(isGallery);
  const [overlay, setOverlay] = useState(isOverlay);
  const [connectError, setConnectError] = useState<string>();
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
        <div className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 5 25 16 16 27 7 16Z" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <circle cx="16" cy="16" r="3" fill="currentColor" />
          </svg>
          <span>Exile Companion</span>
        </div>
        <nav className="tabs" aria-label="Parts">
          {TABS.map((t) => (
            <a key={t.id} href={`#/${t.id}`} className="tab" aria-current={t.id === active && !gallery ? "page" : undefined}>
              {t.label}
            </a>
          ))}
        </nav>
      </header>

      {gallery ? (
        <main className="main">
          <Gallery />
        </main>
      ) : (
        <div className="layout">
          <main className="main">
            <section className="panel" aria-labelledby="panel-title">
              {tab.status !== "live" && <span className={`badge badge-${tab.status}`}>{STATUS_LABEL[tab.status]}</span>}
              <h1 id="panel-title">{tab.question}</h1>
              {tab.status === "live" ? (
                tab.id === "loot" ? (
                  <LootPanel />
                ) : (
                  tab.id === "build" ? <BuildPanel /> : <TonightPanel />
                )
              ) : (
                <ol className="how">
                  {tab.how.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ol>
              )}
            </section>
          </main>
          <aside className="side">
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
