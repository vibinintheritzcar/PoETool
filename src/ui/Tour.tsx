import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const DONE_KEY = "ec.tour.done";

interface TourStep {
  selector: string;
  title: string;
  body: string;
}

const STEPS: TourStep[] = [
  {
    selector: "#paste-item, a.tab[href='#/loot']",
    title: "Check any item: copy, then paste",
    body: "In game, hover an item and press Ctrl+C. Paste it here to see the tooltip, price and trade link. The web app works on its own.",
  },
  {
    selector: ".overlay-link, a.tab[href='#/loot']",
    title: "Optional: the desktop companion",
    body: "A small Windows app for while you play. Hover an item and press its one hotkey (Ctrl+Shift+D unless you change it): it copies the item for you and shows the answer in a little window over the game, so you don't alt-tab or paste. Skip it if copy and paste is enough.",
  },
  {
    selector: ".char",
    title: "Your character",
    body: "Click any box to enter your class, level, or skills — or just tell chat — so verdicts and plans fit your build.",
  },
  {
    selector: ".chat-launcher",
    title: "Ask anything & free AI",
    body: "The chat button in the corner opens Ask anything. Connect OpenRouter there (free models available, no credit card needed) to unlock item verdicts, wiki/price chat, and session plans.",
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
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardHeight, setCardHeight] = useState(180);
  useLayoutEffect(() => {
    const h = cardRef.current?.offsetHeight;
    if (h && h !== cardHeight) setCardHeight(h);
  });

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const step = STEPS[stepIndex];
    // Selectors are tried in order, so a step can fall back (the Loot pane, else the Loot tab).
    const find = () => {
      for (const sel of step.selector.split(",")) {
        const el = document.querySelector(sel.trim());
        if (el && el.getClientRects().length) return el;
      }
      return undefined;
    };
    const target = find();
    const header = document.querySelector(".top");
    const bounds = target?.getBoundingClientRect();
    if (target && bounds && !header?.contains(target) &&
      (bounds.top < (header?.getBoundingClientRect().bottom ?? 0) + 8 || bounds.bottom > window.innerHeight - 16)) {
      target.scrollIntoView({ block: "center" });
    }
    // Measured every frame while the tour is open: fonts loading, the league list filling in or a
    // pane growing all move things without a resize or scroll event.
    let frame = 0;
    let last = "";
    const measure = () => {
      const el = find();
      const r = el?.getBoundingClientRect();
      let next: Rect | undefined;
      if (r && r.width > 0 && r.height > 0) {
        const visibleTop = el && header?.contains(el) ? 8 : (header?.getBoundingClientRect().bottom ?? 0) + 8;
        const top = Math.max(visibleTop, r.top);
        const height = Math.min(r.bottom, window.innerHeight - 16) - top;
        if (height > 0) next = { top, left: r.left, width: r.width, height };
      }
      const key = next ? `${Math.round(next.top)},${Math.round(next.left)},${Math.round(next.width)},${Math.round(next.height)}` : "";
      if (key !== last) {
        last = key;
        setRect(next);
      }
      frame = requestAnimationFrame(measure);
    };
    measure();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") setStepIndex((i) => Math.min(STEPS.length - 1, i + 1));
      if (e.key === "ArrowLeft") setStepIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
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
    // Below the target, else above, else beside it (left, then right), else over its lower edge.
    const gap = 14;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const bottom = rect.top + rect.height;
    const centredLeft = Math.max(16, Math.min(vw - cardWidth - 16, rect.left + rect.width / 2 - cardWidth / 2));
    const sideTop = Math.max(16, Math.min(vh - cardHeight - 16, rect.top));
    if (vh - bottom - gap >= cardHeight + 16) cardStyle = { top: bottom + gap, left: centredLeft, width: cardWidth };
    else if (rect.top - gap >= cardHeight + 16) cardStyle = { top: rect.top - gap - cardHeight, left: centredLeft, width: cardWidth };
    else if (rect.left - gap >= cardWidth + 16) cardStyle = { top: sideTop, left: rect.left - gap - cardWidth, width: cardWidth };
    else if (vw - (rect.left + rect.width) - gap >= cardWidth + 16) cardStyle = { top: sideTop, left: rect.left + rect.width + gap, width: cardWidth };
    else cardStyle = { top: Math.max(16, vh - cardHeight - 16), left: centredLeft, width: cardWidth };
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
      <div className="tour-card" style={cardStyle} ref={cardRef}>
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
