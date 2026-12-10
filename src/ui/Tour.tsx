import { X } from "lucide-react";
import { useEffect, useState } from "react";

const DONE_KEY = "ec.tour.done";

interface TourStep {
  selector: string;
  title: string;
  body: string;
}

const STEPS: TourStep[] = [
  {
    selector: ".loot-start, .item-pane, a.tab[href='#/loot']",
    title: "Check loot in one step",
    body: "Hover an item in PoE2, press Ctrl+C → Ctrl+V on the Loot tab (or use your Windows overlay hotkey) for its tooltip, live price, and trade link.",
  },
  {
    selector: ".char",
    title: "Your character",
    body: "Click any box to enter your class, level, or skills — or just tell chat — so verdicts and plans fit your build.",
  },
  {
    selector: ".connect, .chat",
    title: "Ask anything & free AI",
    body: "Connect OpenRouter (free models available, no credit card needed) to unlock item verdicts, wiki/price chat, and session plans.",
  },
  {
    selector: ".tabs",
    title: "Build · Ascendancies · Plan",
    body: "Switch tabs anytime to follow a PoB guide, browse ascendancy reworks, or generate a farming plan.",
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function isTourDone(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return true;
  }
}

function markTourDone() {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    // Ignore storage errors in private mode.
  }
}

/** Lightweight 4-step spotlight tour shown once on first visit and replayable from the top bar "?" button. */
export function Tour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<Rect>();

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const step = STEPS[stepIndex];
    const measure = () => {
      const el = document.querySelector(step.selector);
      if (!el) {
        setRect(undefined);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setRect(undefined);
        return;
      }
      const clampedTop = Math.max(8, r.top);
      const clampedHeight = Math.max(40, Math.min(r.bottom, window.innerHeight - 16) - clampedTop);
      setRect({ top: clampedTop, left: r.left, width: r.width, height: clampedHeight });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") setStepIndex((i) => Math.min(STEPS.length - 1, i + 1));
      if (e.key === "ArrowLeft") setStepIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stepIndex]);

  if (!open) return null;

  function finish() {
    markTourDone();
    onClose();
  }

  const step = STEPS[stepIndex];
  const isLast = stepIndex === STEPS.length - 1;

  // Position the popover card cleanly near the spotlight without overflowing the viewport.
  const cardWidth = Math.min(340, window.innerWidth - 32);
  let cardStyle: React.CSSProperties;
  if (rect) {
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const placeBelow = spaceBelow >= 190 || rect.top < 190;
    const top = placeBelow
      ? Math.min(window.innerHeight - 190, rect.top + rect.height + 14)
      : Math.max(16, rect.top - 175);
    const left = Math.max(16, Math.min(window.innerWidth - cardWidth - 16, rect.left + rect.width / 2 - cardWidth / 2));
    cardStyle = { top, left, width: cardWidth };
  } else {
    cardStyle = { top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: cardWidth };
  }

  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className={`tour-backdrop${rect ? " tour-backdrop-clear" : ""}`} onClick={finish} />
      {rect && (
        <div
          className="tour-spotlight"
          style={{
            top: Math.max(4, rect.top - 6),
            left: Math.max(4, rect.left - 6),
            width: rect.width + 12,
            height: rect.height + 12,
          }}
          aria-hidden="true"
        />
      )}
      <div className="tour-card" style={cardStyle}>
        <div className="tour-head">
          <span className="tour-count">
            {stepIndex + 1} / {STEPS.length}
          </span>
          <button type="button" className="icon-btn" onClick={finish} aria-label="Close tour">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <h3 id="tour-title" className="tour-title">
          {step.title}
        </h3>
        <p className="tour-body">{step.body}</p>
        <div className="tour-actions">
          <button type="button" className="link link-quiet" onClick={finish}>
            Skip
          </button>
          <div className="tour-nav">
            {stepIndex > 0 && (
              <button type="button" className="btn btn-sm" onClick={() => setStepIndex((i) => i - 1)}>
                Back
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => (isLast ? finish() : setStepIndex((i) => i + 1))}
            >
              {isLast ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
