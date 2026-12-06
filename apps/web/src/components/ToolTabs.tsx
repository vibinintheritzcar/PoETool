// Tabs inside a tool (D44): the Character tool's Overview, Tree, Gear and Skills, and the Planner's
// upgrades and optional target build. Each tab keeps its own route, so links and the back button work.
import { Info } from "lucide-react";
import { href, type RoutePath } from "../app/router.ts";
import { useJourney } from "../state/journey.tsx";
import { NewerContentTag } from "./NewerContent.tsx";

const TABS: Partial<Record<RoutePath, { tool: string; tabs: { path: RoutePath; label: string }[] }>> = {};
const CHARACTER = {
  tool: "Character",
  tabs: [
    { path: "character", label: "Overview" },
    { path: "tree", label: "Passive tree" },
    { path: "gear", label: "Gear" },
    { path: "skills", label: "Skills" },
  ] as { path: RoutePath; label: string }[],
};
const PLANNER = {
  tool: "Planner",
  tabs: [
    { path: "plan", label: "Upgrades" },
    { path: "target", label: "Compare with a target" },
  ] as { path: RoutePath; label: string }[],
};
for (const set of [CHARACTER, PLANNER]) for (const t of set.tabs) TABS[t.path] = set;

/** True on the routes that show a tab bar. */
export const hasTabs = (path: RoutePath) => !!TABS[path];

export function ToolTabs({ current }: { current: RoutePath }) {
  const j = useJourney();
  const set = TABS[current];
  if (!set) return null;
  return (
    <div className="tooltabs">
      <nav className="tooltabs-nav" aria-label={set.tool}>
        {set.tabs.map((t) => (
          <a key={t.path} href={href(t.path)} aria-current={t.path === current ? "page" : undefined}>
            {t.path === "target" && j.target ? `Target: ${j.target.name}` : t.label}
          </a>
        ))}
      </nav>
      <div className="tooltabs-tags">
        {(j.character?.example || j.target?.example) && (
          <span className="example-tag" title="Sample builds, calculated by Path of Building like any pasted build.">
            <Info aria-hidden="true" />
            Example builds
          </span>
        )}
        <NewerContentTag />
      </div>
    </div>
  );
}
