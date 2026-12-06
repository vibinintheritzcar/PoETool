import { Calculator, Copy, PackageOpen, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { issueUrl, versionLine, type FeedbackKind } from "../app/links.ts";
import { FeedbackForm } from "../components/FeedbackForm.tsx";
import { useJourney } from "../state/journey.tsx";

const OPTIONS: { kind: FeedbackKind; icon: typeof Calculator; title: string; text: string }[] = [
  {
    kind: "wrong-number",
    icon: Calculator,
    title: "A number looks wrong",
    text: "A stat, resistance or difference doesn't match the game or Path of Building.",
  },
  {
    kind: "missing",
    icon: PackageOpen,
    title: "Something's missing",
    text: "You went to do something and POETool couldn't, or a page doesn't show what you needed.",
  },
  {
    kind: "adjust",
    icon: SlidersHorizontal,
    title: "Confusing, or needs adjusting",
    text: "Wording you didn't follow, a step that felt wrong, or anything that could work better.",
  },
];

const PAGE_NAMES: Record<string, string> = {
  start: "Start",
  character: "Your character",
  target: "Target build",
  plan: "Upgrade plan",
  tree: "Passive tree",
  gear: "Gear",
  skills: "Skills",
  ai: "AI settings",
};

export function FeedbackPage({ from }: { from: string | null }) {
  const j = useJourney();
  const [copied, setCopied] = useState(false);
  const [copiedContext, setCopiedContext] = useState(false);
  const page = (from && PAGE_NAMES[from]) || "Not sure";
  const code = j.character?.code;

  const copyContext = async () => {
    try {
      await navigator.clipboard.writeText(`${versionLine()}\nPage: ${page}\nWhat happened: `);
      setCopiedContext(true);
    } catch {
      setCopiedContext(false);
    }
  };

  const copy = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="page">
      <div className="pagehead">
        <h1>Send feedback</h1>
        <p className="lede">
          POETool is new, and reports decide what gets fixed and built next. Write it below without an account, or use a GitHub form if you
          have one.
        </p>
      </div>

      <FeedbackForm page={page} code={code} kinds={OPTIONS} />

      <h2 className="section-title">Have a GitHub account?</h2>
      <ul className="feedback-options">
        {OPTIONS.map(({ kind, icon: Icon, title, text }) => (
          <li key={kind} className="plate feedback-option">
            <Icon aria-hidden="true" strokeWidth={1.75} />
            <p>
              <strong>{title}</strong>
              <span>{text}</span>
            </p>
            <a className="btn" href={issueUrl(kind, page)} target="_blank" rel="noreferrer">
              Report on GitHub
            </a>
          </li>
        ))}
      </ul>

      <section className="feedback-facts" aria-labelledby="facts-title">
        <h2 className="section-title" id="facts-title">
          Before you report
        </h2>
        <ul>
          <li>
            Every report is posted publicly on GitHub, including ones sent with the form, so leave out anything private. Your build code is
            only shared if you include it.
          </li>
          <li>If a number looks wrong, include your build code so we can open the same build and check it.</li>
          <li>The report form adds your POETool version for you. Reporting somewhere else? Copy it with the button below.</li>
        </ul>
        <button className="btn btn-small" onClick={copyContext}>
          {copiedContext ? "Version and page copied" : "Copy version and page"}
        </button>
        {code && (
          <button className="btn btn-small" onClick={copy}>
            <Copy aria-hidden="true" />
            {copied ? "Copied" : "Copy my build code"}
          </button>
        )}
      </section>
    </div>
  );
}
