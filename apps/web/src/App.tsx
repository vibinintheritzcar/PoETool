// POETool app shell (D44): the site header, the current tool's tabs, the page and the AI chat.
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useChat } from "./ai/chat.ts";
import { href, useRoute, navigate, type RoutePath } from "./app/router.ts";
import { ChatDock } from "./components/ChatDock.tsx";
import { PasteCharacter } from "./components/PasteCharacter.tsx";
import { SiteHeader } from "./components/SiteHeader.tsx";
import { ToolTabs } from "./components/ToolTabs.tsx";
import { Walkthrough } from "./components/Walkthrough.tsx";
import { readLeague, saveLeague } from "./data/trade.ts";
import { AiPage } from "./pages/AiPage.tsx";
import { CharacterPage } from "./pages/CharacterPage.tsx";
import { FeedbackPage } from "./pages/FeedbackPage.tsx";
import { GearPage } from "./pages/GearPage.tsx";
import { PlanPage } from "./pages/PlanPage.tsx";
import { ProfilesPage } from "./pages/ProfilesPage.tsx";
import { SkillsPage } from "./pages/SkillsPage.tsx";
import { CraftingPage } from "./pages/CraftingPage.tsx";
import { ItemCheckerPage } from "./pages/ItemCheckerPage.tsx";
import { MapCheckPage } from "./pages/MapCheckPage.tsx";
import { StartPage } from "./pages/StartPage.tsx";
import { TargetPage } from "./pages/TargetPage.tsx";
import { JourneyProvider, useJourney } from "./state/journey.tsx";

const TreePage = lazy(() => import("./pages/TreePage.tsx").then(({ TreePage }) => ({ default: TreePage })));
const LabPage = lazy(() => import("./pages/LabPage.tsx").then(({ LabPage }) => ({ default: LabPage })));

class DeferredPage extends Component<{ children: ReactNode; label: string }, { error: boolean }> {
  override state = { error: false };

  static getDerivedStateFromError() {
    return { error: true };
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="page">
          <p role="alert">This view couldn't load.</p>
          <button className="btn btn-small" onClick={() => window.location.reload()}>
            Reload POETool
          </button>
        </div>
      );
    }
    return (
      <Suspense
        fallback={
          <p className="page" role="status">
            Loading {this.props.label}…
          </p>
        }
      >
        {this.props.children}
      </Suspense>
    );
  }
}

const TITLES: Record<RoutePath, string> = {
  start: "Home",
  character: "Your character",
  profiles: "Build profiles",
  target: "Target build",
  plan: "Upgrade plan",
  tree: "Passive tree",
  gear: "Gear",
  skills: "Skills",
  items: "Item checker",
  craft: "Crafting helper",
  maps: "Map check",
  ai: "AI settings",
  feedback: "Send feedback",
  settings: "Settings",
  lab: "Engine lab",
};

const WALKTHROUGH_KEY = "poetool.walkthrough.v1";

function Shell({ practice }: { practice: boolean }) {
  const chat = useChat();
  const { path, query } = useRoute();
  const j = useJourney();
  const current: RoutePath = path ?? "start";
  const [tour, setTour] = useState(false);
  const [offerTour, setOfferTour] = useState(() => {
    if (practice) return false;
    try {
      return !localStorage.getItem(WALKTHROUGH_KEY);
    } catch {
      return false;
    }
  });
  const replay = useRef<HTMLButtonElement>(null);
  const [league, setLeague] = useState(readLeague);
  const closeTour = () => {
    try {
      localStorage.setItem(WALKTHROUGH_KEY, "seen");
    } catch {
      /* Private storage may be unavailable. */
    }
    setTour(false);
    setOfferTour(false);
    (replay.current ?? document.querySelector<HTMLElement>("#content textarea, #content a, #content button"))?.focus();
  };

  useEffect(() => {
    if (!path) navigate("start");
  }, [path]);

  useEffect(() => {
    document.title = `${TITLES[current]} | POETool`;
    // A new page starts at its top. On phones .main is the scroller, and it kept the last page's position.
    document.querySelector(".main")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [current]);

  const focus = Number(query.get("focus")) || null;

  return (
    <div className="app">
      <SiteHeader current={current} />
      <div className={chat.open ? "shell chat-open" : "shell"}>
        <div className="main">
          <div>
            <ToolTabs current={current} />
            {tour && <Walkthrough onClose={closeTour} />}
            {practice && (
              <p className="practice-note">
                You’re trying the example. Nothing here changes your own builds. <a href={window.location.pathname}>Back to my build</a>
              </p>
            )}
            <PasteCharacter />
            {(j.restoreErrors.character || j.restoreErrors.target) && (
              <div className="paste-status openbox-actions">
                <p role="alert">
                  {[
                    j.restoreErrors.character && `Saved character: ${j.restoreErrors.character}`,
                    j.restoreErrors.target && `Saved target: ${j.restoreErrors.target}`,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </p>
                <button className="btn btn-small" onClick={j.retrySavedBuilds} disabled={j.loading.character || j.loading.target}>
                  Retry saved builds
                </button>
              </div>
            )}
            {j.storageError && (
              <p className="paste-status" role="alert">
                This browser couldn't save your latest changes.
              </p>
            )}
          </div>
          <main id="content" className="content">
            {current === "start" && (
              <StartPage
                showGuide={query.has("guide")}
                another={query.has("new")}
                onWalkthrough={offerTour && !tour ? () => setTour(true) : undefined}
              />
            )}
            {current === "character" && <CharacterPage showCheckup={query.has("checkup")} />}
            {current === "profiles" &&
              (practice ? (
                <p className="page">
                  Profiles hold your own builds. <a href={window.location.pathname + "#/profiles"}>Leave the example</a> to manage them.
                </p>
              ) : (
                <ProfilesPage refresh={query.has("refresh")} />
              ))}
            {current === "target" && <TargetPage />}
            {current === "plan" && <PlanPage focusStep={query.get("step")} />}
            {current === "tree" && (
              <DeferredPage key="tree" label="passive tree">
                <TreePage focus={focus} guide={query.get("build") === "target"} />
              </DeferredPage>
            )}
            {current === "gear" && <GearPage />}
            {current === "skills" && <SkillsPage skill={query.get("skill")} />}
            {current === "items" && <ItemCheckerPage />}
            {current === "craft" && <CraftingPage />}
            {current === "maps" && <MapCheckPage />}
            {current === "ai" && <AiPage code={query.get("code")} state={query.get("state")} />}
            {current === "feedback" && <FeedbackPage from={query.get("from")} />}
            {current === "settings" && (
              <div className="page page-narrow">
                <h1>Settings</h1>
                <div className="openbox-actions character-actions">
                  {!practice && (
                    <button className="btn btn-primary" ref={replay} onClick={() => setTour(true)}>
                      Replay walkthrough
                    </button>
                  )}
                  {!practice && (
                    <a className="btn btn-quiet" href="?practice=1#/plan">
                      Try the example
                    </a>
                  )}
                  <a className="btn" href={href("ai")}>
                    AI settings
                  </a>
                </div>
                {!practice && (
                  <label className="trade-league">
                    Trade league{" "}
                    <input
                      className="field"
                      value={league}
                      onChange={(event) => {
                        setLeague(event.target.value);
                        saveLeague(event.target.value);
                      }}
                    />
                  </label>
                )}
                <p className="fine-print">
                  POETool {__APP_VERSION__} runs Path of Building {__POB_VERSION__} in your browser. It is a free fan project, not
                  affiliated with or endorsed by Grinding Gear Games.
                </p>
              </div>
            )}
            {current === "lab" && (
              <DeferredPage key="lab" label="engine lab">
                <LabPage />
              </DeferredPage>
            )}
          </main>
        </div>
        <ChatDock />
      </div>
    </div>
  );
}

export function App() {
  // ?practice=1 opens the example without saving anything. Older #/…?example=1 links (D25) do the same.
  const practice = new URLSearchParams(window.location.search).has("practice") || /[?&]example=1(&|$)/.test(window.location.hash);
  return (
    <JourneyProvider practice={practice}>
      <Shell practice={practice} />
    </JourneyProvider>
  );
}
