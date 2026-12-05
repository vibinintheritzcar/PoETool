import { Sparkles } from "lucide-react";
import { POE_NINJA_URL } from "../app/links.ts";
import { navigate } from "../app/router.ts";
import { ImportBox } from "../components/ImportBox.tsx";
import { useJourney } from "../state/journey.tsx";

export function StartPage({ showGuide = false }: { showGuide?: boolean }) {
  const j = useJourney();

  return (
    <div className="page">
      <div className="start">
        <div>
          <h1>Find out what to upgrade next</h1>
          <p className="lede">
            Open your character and POETool works out its numbers with Path of Building's own engine, compares it with a build you'd like to
            reach, and lists the upgrades that help most, in order.
          </p>

          <ImportBox
            role="character"
            label="Open your character"
            hint="Paste a Path of Building code. The guide below shows where to copy it."
            submitLabel="Open character"
            onDone={() => navigate("character")}
          />

          <div className="alt-options">
            <details className="code-guide" open={showGuide || undefined}>
              <summary>Get your Path of Building code</summary>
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
                <li>
                  Back in POETool, click outside any text field and press <kbd>Ctrl+V</kbd> or <kbd>⌘V</kbd> on any page.
                </li>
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
                <strong>Not ready? Try the example</strong>
                <span>A level 90 Titan with a Warbringer target, calculated by Path of Building like a pasted build.</span>
              </span>
              <button
                className="btn"
                onClick={() => {
                  j.loadExample("character");
                  j.loadExample("target");
                  navigate("character");
                }}
              >
                Open the example
              </button>
            </div>
          </div>
        </div>

        <aside className="plate howto" aria-labelledby="howto-title">
          <h2 id="howto-title">How it works</h2>
          <ol>
            <li>
              <span className="howto-num" aria-hidden="true">
                1
              </span>
              <span>
                <strong>Your character</strong>
                <p>See how tough you are and how hard you hit, in plain words, with anything urgent called out.</p>
              </span>
            </li>
            <li>
              <span className="howto-num" aria-hidden="true">
                2
              </span>
              <span>
                <strong>Target build</strong>
                <p>Pick a build to aim for, like a guide you're following, and see how far away it is.</p>
              </span>
            </li>
            <li>
              <span className="howto-num" aria-hidden="true">
                3
              </span>
              <span>
                <strong>Upgrade plan</strong>
                <p>Step-by-step upgrades, each with exactly what to get and what it changes.</p>
              </span>
            </li>
          </ol>
          <p className="howto-version">
            Numbers come from Path of Building {__POB_VERSION__}, running unchanged in your browser. Nothing you paste leaves this device
            unless you ask for AI advice, which sends a summary of your build to your chosen AI provider.
          </p>
        </aside>
      </div>
    </div>
  );
}
