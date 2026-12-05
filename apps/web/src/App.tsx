// POETool app shell: the side rail, the journey header and the current page.
import { Component, lazy, Suspense, useEffect, type ReactNode } from "react";
import { useRoute, navigate, type RoutePath } from "./app/router.ts";
import { JourneyHeader } from "./components/JourneyHeader.tsx";
import { PasteCharacter } from "./components/PasteCharacter.tsx";
import { Rail } from "./components/Rail.tsx";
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
          <button className="btn btn-small" onClick={() => window.location.reload()}>Reload POETool</button>
        </div>
      );
    }
    return <Suspense fallback={<p className="page" role="status">Loading {this.props.label}…</p>}>{this.props.children}</Suspense>;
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
  lab: "Engine lab",
};

function Shell() {
  const { path, query } = useRoute();
  const j = useJourney();
  const hasBuild = !!j.character || !!j.loading.character;
  const current: RoutePath = path ?? (hasBuild ? "character" : "start");

  useEffect(() => {
    if (!path) navigate(hasBuild ? "character" : "start");
  }, [path, hasBuild]);

  // A link with ?example=1 opens straight into the example, for demos and sharing.
  const wantsExample = query.get("example") === "1";
  useEffect(() => {
    if (wantsExample && !j.character) {
      j.loadExample("character");
      j.loadExample("target");
    }
  }, [wantsExample, j]);

  useEffect(() => {
    document.title = `${TITLES[current]} | POETool`;
  }, [current]);

  const focus = Number(query.get("focus")) || null;

  return (
    <div className="shell">
      <Rail current={current} />
      <div className="main">
        <div>
          {current !== "start" && current !== "lab" && current !== "feedback" && current !== "ai" && <JourneyHeader />}
          <PasteCharacter />
          {(j.restoreErrors.character || j.restoreErrors.target) && (
            <div className="paste-status openbox-actions">
              <p role="alert">
                {[
                  j.restoreErrors.character && `Saved character: ${j.restoreErrors.character}`,
                  j.restoreErrors.target && `Saved target: ${j.restoreErrors.target}`,
                ].filter(Boolean).join(" ")}
              </p>
              <button className="btn btn-small" onClick={j.retrySavedBuilds} disabled={j.loading.character || j.loading.target}>
                Retry saved builds
              </button>
            </div>
          )}
          {j.storageError && <p className="paste-status" role="alert">This browser couldn't save your latest changes.</p>}
        </div>
        <main id="content" className="content">
          {current === "start" && <StartPage showGuide={query.has("guide")} />}
          {current === "character" && <CharacterPage />}
          {current === "profiles" && <ProfilesPage />}
          {current === "target" && <TargetPage />}
          {current === "plan" && <PlanPage focusStep={query.get("step")} />}
          {current === "tree" && (
            <DeferredPage key="tree" label="passive tree">
              <TreePage focus={focus} />
            </DeferredPage>
          )}
          {current === "gear" && <GearPage />}
          {current === "skills" && <SkillsPage />}
          {current === "ai" && <AiPage code={query.get("code")} state={query.get("state")} />}
          {current === "feedback" && <FeedbackPage from={query.get("from")} />}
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
  return (
    <JourneyProvider>
      <Shell />
    </JourneyProvider>
  );
}
