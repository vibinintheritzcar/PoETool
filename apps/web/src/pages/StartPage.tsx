// Home (D44): the current character first when one is open (its top issue, next upgrade and a way
// back in), otherwise opening a build; the tools, grouped by activity, below either way.
import { ArrowRight, Sparkles } from "lucide-react";
import { POE_NINJA_URL } from "../app/links.ts";
import { href, navigate } from "../app/router.ts";
import { shownGroups } from "../app/tools.ts";
import { ImportBox } from "../components/ImportBox.tsx";
import { buildLine, useJourney } from "../state/journey.tsx";

export function StartPage({
  showGuide = false,
  onWalkthrough,
  another = false,
}: {
  showGuide?: boolean;
  onWalkthrough?: () => void;
  /** Open a different build while one is already open. */
  another?: boolean;
}) {
  const j = useJourney();
  const c = j.character;
  return (
    <div className="page home">
      {c && !another ? <CurrentBuild /> : <OpenBuild showGuide={showGuide} onWalkthrough={onWalkthrough} another={!!c} />}
      <Tools />
      <p className="fine-print">
        Numbers come from Path of Building {__POB_VERSION__}, running in your browser. Your builds stay on this device. POETool is a free
        fan project, not affiliated with or endorsed by Grinding Gear Games.
      </p>
    </div>
  );
}

function CurrentBuild() {
  const j = useJourney();
  const c = j.character!;
  const next = j.steps.find((s) => s.id === j.nextStepId);
  const issue = j.problems.find((p) => p.severity === "high") ?? j.problems[0];
  return (
    <section className="plate home-build" aria-labelledby="home-build-title">
      <p className="home-build-role">Your character</p>
      <h1 id="home-build-title">{c.name}</h1>
      <p className="home-build-line">
        {buildLine(c)}
        {c.example ? " · example build" : ""}
      </p>
      <dl className="home-build-facts">
        {issue && (
          <div>
            <dt>Top issue</dt>
            <dd>{issue.title}</dd>
          </div>
        )}
        <div>
          <dt>Next upgrade</dt>
          <dd>
            {next
              ? `${next.title} (${next.headline})`
              : j.ranking.status === "busy"
                ? "Path of Building is ranking upgrades…"
                : "Open the planner to rank upgrades."}
          </dd>
        </div>
      </dl>
      <div className="home-build-actions">
        <a className="btn btn-primary" href={href("plan")}>
          {next ? "Resume the planner" : "Open the planner"}
        </a>
        <a className="btn" href={href("character")}>
          Open character
        </a>
        <a className="btn btn-quiet" href={href("start", { new: "1" })}>
          Open another build
        </a>
      </div>
    </section>
  );
}

function Tools() {
  const j = useJourney();
  return (
    <section className="home-tools" aria-labelledby="home-tools-title">
      <h2 className="section-title" id="home-tools-title">
        Tools
      </h2>
      {shownGroups().map((g) => (
        <div key={g.id} className="home-group">
          <h3>{g.label}</h3>
          <ul className="toolcards">
            {g.tools.map((t) => (
              <li key={t.path}>
                <a className="plate toolcard" href={href(t.path)}>
                  <t.icon aria-hidden="true" strokeWidth={1.75} />
                  <strong>{t.label}</strong>
                  <span>{t.description}</span>
                  {t.needsBuild && !j.character && <span className="toolcard-needs">Needs your build</span>}
                  <ArrowRight aria-hidden="true" className="toolcard-arrow" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="home-ai">
        <Sparkles aria-hidden="true" />
        Stuck on something else? <strong>Ask AI</strong> at the top of every page: builds, farming, crafting, trading or anything else.
      </p>
    </section>
  );
}

function OpenBuild({ showGuide, onWalkthrough, another }: { showGuide: boolean; onWalkthrough?: () => void; another: boolean }) {
  return (
    <div className="start">
      <div>
        <h1>{another ? "Open another build" : "Your PoE 2 toolkit"}</h1>
        <p className="lede">
          {another
            ? "Paste another Path of Building code. The build you have open now stays in your saved builds if you saved it."
            : "Paste your character and Path of Building measures what to change next. Or ask the AI anything about the game."}
        </p>

        <ImportBox
          role="character"
          label="Open your character"
          hint="Paste a Path of Building code."
          submitLabel="Open character"
          onDone={() => navigate("character")}
        />

        <div className="alt-options">
          <details className="code-guide" open={showGuide || undefined}>
            <summary>Get my character code</summary>
            <h2>Quickest, no install</h2>
            <ol>
              <li>
                Open{" "}
                <a href={POE_NINJA_URL} target="_blank" rel="noreferrer">
                  poe.ninja for PoE 2
                </a>
                , click <strong>Log in</strong> at the top right, and connect your Path of Exile account.
              </li>
              <li>On your account page, refresh your character list and pick your character.</li>
              <li>
                Click <strong>Copy PoB code</strong>.
              </li>
              <li>Back here, paste it into the box above and press Open character.</li>
            </ol>
            <p>To update your build, refresh your character on poe.ninja, copy its code again, then paste it in POETool.</p>
            <h2>Using Path of Building desktop</h2>
            <ol>
              <li>
                Open your character in Path of Building for PoE 2. Use <strong>Import/Export Build</strong> to import or refresh it if
                needed.
              </li>
              <li>
                In <strong>Import/Export Build</strong>, generate and copy the build code.
              </li>
              <li>Switch back to POETool and paste the code.</li>
            </ol>
          </details>
          <div className="alt">
            <Sparkles aria-hidden="true" strokeWidth={1.75} />
            <span>
              <strong>No code yet? Try the example</strong>
              <span>A level 90 Titan, measured like a pasted build. Your own builds aren't touched.</span>
            </span>
            <a className="btn" href="?practice=1#/plan">
              Try the example
            </a>
          </div>
          {onWalkthrough && (
            <button className="btn btn-quiet start-tour" onClick={onWalkthrough}>
              Quick walkthrough
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
