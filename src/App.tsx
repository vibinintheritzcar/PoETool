import { useEffect, useState } from "react";
import { STATUS_LABEL, TABS, tabFromHash, type TabId } from "./tabs.ts";
import { Gallery } from "./ui/Gallery.tsx";
import { PasteItem } from "./ui/PasteItem.tsx";

const isGallery = () => window.location.hash === "#/gallery";

export function App() {
  const [active, setActive] = useState<TabId>(() => tabFromHash(window.location.hash));
  const [gallery, setGallery] = useState(isGallery);

  useEffect(() => {
    const onHash = () => {
      setActive(tabFromHash(window.location.hash));
      setGallery(isGallery());
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const tab = TABS.find((t) => t.id === active)!;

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
            <a
              key={t.id}
              href={`#/${t.id}`}
              className="tab"
              aria-current={t.id === active && !gallery ? "page" : undefined}
            >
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
      <main className="main">
        <p className="intro">
          One place for Path of Exile 2: prices, builds and what to do next, with an AI that knows
          your character.
        </p>

        <section className="panel" aria-labelledby="panel-title">
          <span className={`badge badge-${tab.status}`}>{STATUS_LABEL[tab.status]}</span>
          <h1 id="panel-title">{tab.question}</h1>
          <ol className="how">
            {tab.how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          {tab.id === "loot" && <PasteItem />}
        </section>

        <aside className="ask">
          <h2>Ask anything</h2>
          <p>
            A chat on every tab that looks things up for you: mechanics, quests, prices, builds.
            You'll connect your own OpenRouter account, so it costs the site nothing and you control
            the spend.
          </p>
        </aside>
      </main>
      )}

      <footer className="foot">
        Made for our guild. Not affiliated with or endorsed by Grinding Gear Games.
      </footer>
    </div>
  );
}
