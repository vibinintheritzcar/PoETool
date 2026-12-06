import { Check, FolderOpen, Gem, MessageSquare, Network, ScanSearch, Settings, Shirt } from "lucide-react";
import { href, type RoutePath } from "../app/router.ts";
import { useJourney } from "../state/journey.tsx";

function BrandMark() {
  // A step numeral's frame: one outlined square holding a filled one, the target and you.
  return (
    <svg className="brand-mark" viewBox="0 0 22 22" aria-hidden="true">
      <rect x="1.75" y="1.75" width="18.5" height="18.5" rx="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="5.5" y="9.5" width="11" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function Rail({ current }: { current: RoutePath }) {
  const j = useJourney();
  const stepsLeft = j.steps.filter((st) => !j.done.includes(st.id)).length;

  const diffCount = j.realDiff ? j.realDiff.skills.length + j.realDiff.gear.length + (j.realDiff.passives?.missing.length ? 1 : 0) : 0;
  const planSub = !j.character
    ? "Not started"
    : j.steps.length > 0
      ? stepsLeft === 0
        ? "All steps done"
        : `${stepsLeft} ${stepsLeft === 1 ? "step" : "steps"} to go`
      : j.realDiff
        ? `${diffCount} ${diffCount === 1 ? "difference" : "differences"}`
        : j.target
          ? "Needs the target's code"
          : j.character.source === "engine"
            ? "Ask for advice"
            : "Not started";

  const journey: { path: RoutePath; label: string; short: string; sub: string; state: "done" | "next" | "todo" }[] = [
    {
      path: "character",
      label: "Your character",
      short: "Character",
      sub: j.character ? `${j.character.name}, level ${j.character.level}` : j.loading.character ? "Loading…" : "Not opened yet",
      state: j.character ? "done" : "next",
    },
    {
      path: "target",
      label: "Target build",
      short: "Target",
      sub: j.target ? j.target.name : j.loading.target ? "Loading…" : "Not chosen yet",
      state: j.target ? "done" : j.character ? "next" : "todo",
    },
    {
      path: "plan",
      label: "Upgrade plan",
      short: "Plan",
      sub: planSub,
      state:
        j.steps.length > 0 && stepsLeft === 0 ? "done" : j.character && (j.target || j.character.source === "engine") ? "next" : "todo",
    },
  ];

  // `short` labels the icon on narrow screens, where the full label doesn't fit.
  const explore: { path: RoutePath; label: string; short: string; icon: typeof Network }[] = [
    { path: "profiles", label: "Build profiles", short: "Builds", icon: FolderOpen },
    { path: "tree", label: "Passive tree", short: "Tree", icon: Network },
    { path: "gear", label: "Gear", short: "Gear", icon: Shirt },
    { path: "skills", label: "Skills", short: "Skills", icon: Gem },
    { path: "items", label: "Item checker", short: "Check", icon: ScanSearch },
    { path: "settings", label: "Settings", short: "Settings", icon: Settings },
  ];

  return (
    <nav className="rail" aria-label="Main">
      <div className="brand-row">
        <a className="brand" href={href(j.character ? "character" : "start")}>
          <BrandMark />
          POETool
        </a>
        {/* The guild test (D42): a small reminder that reports are wanted. */}
        <a
          className="test-badge"
          href={href("feedback", current === "feedback" || current === "lab" ? undefined : { from: current })}
          title="POETool is being tested by a few players. Tell us what's wrong or confusing."
        >
          Guild test
        </a>
      </div>

      <p className="rail-group" id="journey-label">
        Your journey
      </p>
      <ol className="journey" aria-labelledby="journey-label">
        {journey.map((s, i) => (
          <li key={s.path}>
            <a className="jstep" href={href(s.path)} aria-current={current === s.path ? "page" : undefined}>
              <span className={`jmark is-${s.state}`} aria-hidden="true">
                {s.state === "done" ? <Check size={15} strokeWidth={3} /> : i + 1}
              </span>
              <span className="jstep-label">
                <span className="jl-long">{s.label}</span>
                <span className="jl-short" aria-hidden="true">
                  {s.short}
                </span>
                <span className="sr-only">{s.state === "done" ? " (done)" : s.state === "next" ? " (next)" : ""}</span>
              </span>
              <span className="jstep-sub">{s.sub}</span>
            </a>
          </li>
        ))}
      </ol>

      <p className="rail-group" id="explore-label">
        Explore
      </p>
      <ul className="navlist" aria-labelledby="explore-label">
        {explore.map(({ path, label, short, icon: Icon }) => (
          <li key={path}>
            <a className="navlink" href={href(path)} aria-current={current === path ? "page" : undefined} title={label}>
              <Icon strokeWidth={1.75} aria-hidden="true" />
              <span className="navlabel">{label}</span>
              <span className="navshort" aria-hidden="true">
                {short}
              </span>
            </a>
          </li>
        ))}
      </ul>

      <details
        className="rail-more"
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest("a")) e.currentTarget.open = false;
        }}
      >
        <summary>More</summary>
        <ul>
          {explore.map(({ path, label }) => (
            <li key={path}>
              <a href={href(path)} aria-current={current === path ? "page" : undefined}>
                {label}
              </a>
            </li>
          ))}
          <li>
            <a href={href("feedback", { from: current })}>Send feedback</a>
          </li>
        </ul>
      </details>

      <div className="rail-foot">
        <a
          className="navlink feedbacklink"
          href={href("feedback", current === "feedback" || current === "lab" ? undefined : { from: current })}
          aria-current={current === "feedback" ? "page" : undefined}
          title="Send feedback"
        >
          <MessageSquare strokeWidth={1.75} aria-hidden="true" />
          <span className="navlabel">Send feedback</span>
          <span className="navshort" aria-hidden="true">
            Feedback
          </span>
        </a>
      </div>
    </nav>
  );
}
