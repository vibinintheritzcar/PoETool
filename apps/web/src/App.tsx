// POETool app shell: the side rail, the journey header and the current page.
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { href, useRoute, navigate, type RoutePath } from "./app/router.ts";
import { JourneyHeader } from "./components/JourneyHeader.tsx";
import { PasteCharacter } from "./components/PasteCharacter.tsx";
import { Rail } from "./components/Rail.tsx";
import { Walkthrough } from "./components/Walkthrough.tsx";
import { readLeague, saveLeague } from "./data/trade.ts";
import { AiPage } from "./pages/AiPage.tsx";
import { CharacterPage } from "./pages/CharacterPage.tsx";
import { FeedbackPage } from "./pages/FeedbackPage.tsx";
import { GearPage } from "./pages/GearPage.tsx";
import { PlanPage } from "./pages/PlanPage.tsx";
import { ProfilesPage } from "./pages/ProfilesPage.tsx";
import { SkillsPage } from "./pages/SkillsPage.tsx";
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
  start: "Open your character",
  character: "Your character",
  profiles: "Build profiles",
  target: "Target build",
  plan: "Upgrade plan",
  tree: "Passive tree",
  gear: "Gear",
  skills: "Skills",
  ai: "AI advice",
  feedback: "Send feedback",
  settings: "Settings",
  lab: "Engine lab",
};

const WALKTHROUGH_KEY = "poetool.walkthrough.v1";

function Shell({ practice }: { practice: boolean }) {
  const { path, query } = useRoute();
  const j = useJourney();
  const hasBuild = !!j.character || !!j.loading.character;
  const current: RoutePath = path ?? (hasBuild ? "character" : "start");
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
    if (!path) navigate(hasBuild ? "character" : "start");
  }, [path, hasBuild]);

  useEffect(() => {
    document.title = `${TITLES[current]} | POETool`;
  }, [current]);

  const focus = Number(query.get("focus")) || null;

  return (
    <div className="shell">
      <Rail current={current} />
      <div className="main">
        <div>
          {!["start", "plan", "lab", "feedback", "settings", "ai"].includes(current) && <JourneyHeader />}
          {tour && <Walkthrough onClose={closeTour} />}
          {practice && <p className="practice-note">You’re using the example in a separate practice tab.</p>}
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
            <StartPage showGuide={query.has("guide")} onWalkthrough={offerTour && !tour ? () => setTour(true) : undefined} />
          )}
          {current === "character" && <CharacterPage showCheckup={query.has("checkup")} />}
          {current === "profiles" &&
            (practice ? (
              <p className="page">Use your original POETool tab to manage profiles.</p>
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
                  <a className="btn btn-quiet" href="?practice=1#/plan" target="_blank" rel="noopener noreferrer">
                    Open practice build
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
            </div>
          )}
          {current === "lab" && (
            <DeferredPage key="lab" label="engine lab">
              <LabPage />
            </DeferredPage>
          )}
        </main>
      </div>
    </div>
  );
}

export function App() {
  const practice = new URLSearchParams(window.location.search).has("practice");
  return (
    <JourneyProvider practice={practice}>
      <Shell practice={practice} />
    </JourneyProvider>
  );
}
