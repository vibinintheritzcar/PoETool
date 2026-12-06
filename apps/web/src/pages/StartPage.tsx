import { Sparkles } from "lucide-react";
import { POE_NINJA_URL } from "../app/links.ts";
import { navigate } from "../app/router.ts";
import { ImportBox } from "../components/ImportBox.tsx";

export function StartPage({ showGuide = false, onWalkthrough }: { showGuide?: boolean; onWalkthrough?: () => void }) {
  return (
    <div className="page">
      <div className="start">
        <div>
          <h1>Find out what to upgrade next</h1>
          <p className="lede">Paste your character to see what to improve next.</p>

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
          <p className="fine-print">
            Numbers come from Path of Building {__POB_VERSION__}, running in your browser. Your builds stay on this device. POETool is a
            free fan project, not affiliated with or endorsed by Grinding Gear Games.
          </p>
        </div>
      </div>
    </div>
  );
}
