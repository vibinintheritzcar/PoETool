import { Copy, Info } from "lucide-react";
import { useState } from "react";
import { href, type RoutePath } from "../app/router.ts";
import { buildLine, useJourney } from "../state/journey.tsx";
import { NewerContentTag } from "./NewerContent.tsx";

function Arrow() {
  return (
    <svg className="jarrow" viewBox="0 0 52 12" aria-hidden="true">
      <path d="M1 6h46" stroke="currentColor" strokeWidth="1.5" />
      <path d="M44 1.5 50 6l-6 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function PlainExactToggle() {
  const { exact, setExact } = useJourney();
  return (
    <div className="names-toggle">
      <span className="segmented-label" id="names-label">Stat names</span>
      <div className="segmented" role="radiogroup" aria-labelledby="names-label">
        <button role="radio" aria-checked={!exact} onClick={() => setExact(false)}>Plain</button>
        <button role="radio" aria-checked={exact} onClick={() => setExact(true)}>Path of Building</button>
      </div>
    </div>
  );
}

/** Pages whose numbers have plain and Path of Building names; elsewhere the switch would do nothing. */
const NAMED_STATS: RoutePath[] = ["character", "target", "plan"];

export function JourneyHeader({ current }: { current: RoutePath }) {
  const j = useJourney();
  const [copied, setCopied] = useState(false);
  const code = j.character?.code;

  const copy = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <header className="jheader">
      <a className="buildchip" href={href("character")}>
        <span className="buildchip-role">Your character</span>
        {j.character ? (
          <span className="buildchip-name">
            {j.character.name}, {buildLine(j.character)}
          </span>
        ) : (
          <span className={`buildchip-name ${j.loading.character ? "is-loading" : "is-empty"}`}>
            {j.loading.character ? "Loading…" : "Not opened yet"}
          </span>
        )}
      </a>
      <Arrow />
      <a className="buildchip" href={href("target")}>
        <span className="buildchip-role">Target build</span>
        {j.target ? (
          <span className="buildchip-name">
            {j.target.name}, level {j.target.level}
          </span>
        ) : (
          <span className={`buildchip-name ${j.loading.target ? "is-loading" : "is-empty"}`}>
            {j.loading.target ? "Loading…" : "Choose one"}
          </span>
        )}
      </a>
      {(j.character?.example || j.target?.example) && (
        <span className="example-tag" title="Sample builds, calculated by Path of Building like any pasted build.">
          <Info aria-hidden="true" />
          Example builds
        </span>
      )}
      <NewerContentTag />
      <span className="spacer" />
      {NAMED_STATS.includes(current) && <PlainExactToggle />}
      {code && (
        <button className="btn btn-small" onClick={copy}>
          <Copy aria-hidden="true" />
          {copied ? "Copied" : "Copy your PoB code"}
        </button>
      )}
    </header>
  );
}
