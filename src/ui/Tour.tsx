import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const DONE_KEY = "ec.tour.done";

interface TourStep {
  /** What to light up; tried in order. None: the card sits in the middle. */
  selector?: string;
  title: string;
  body: string;
  /** Short lines under the body, one per thing. */
  points?: string[];
}

// Plain words, one idea per step, what to do before why. Written for a player who has never seen
// the site: no "verdict", "overlay" or "PoB" without saying what it is.
const STEPS: TourStep[] = [
  {
    title: "Welcome, exile",
    body: "Exile Companion helps you follow a build guide step by step, tells you what your loot is worth and plans your play session. Here's the one-minute tour.",
    points: ["No account: everything stays in this browser.", "Skip any time with Esc, or replay it from the ? at the top."],
  },
  {
    selector: ".start-pane, .guide-head, a.tab[href='#/build']",
    title: "1. Follow a build guide",
    body: "Paste the link of the guide you follow: a maxroll guide, a pobb.in link or a Path of Building code. No guide yet? Ask the chat to find one.",
    points: ["You see the gems you still need, the next passives to take and the guide's gear, for your level.", "Tick things off as you go, or paste your own Path of Building code to compare."],
  },
  {
    selector: ".char",
    title: "2. Say who you play",
    body: "Pick your class and ascendancy and fill in your level. It takes ten seconds, and every answer after that fits your character.",
  },
  {
    selector: ".chat-launcher",
    title: "3. Turn on the AI helper (free)",
    body: "Open the chat with this button and press Connect with OpenRouter. Free models work, and no credit card is needed.",
    points: [
      "Ask anything about the game; it looks up the wiki and prices.",
      "Ask it to find a build guide for your class.",
      "Tell it about your character and it fills in step 2 for you.",
    ],
  },
  {
    selector: "a.tab[href='#/loot']",
    title: "4. Check any item",
    body: "On the Loot tab: in the game, point at an item and press Ctrl+C, then paste it there with Ctrl+V.",
    points: ["You see the item, what it sells for, and advice: Equip, Keep, Sell, Salvage or Vendor.", "No game open? Try currency or Try unique show an example."],
  },
  {
    selector: ".tabs",
    title: "5. The other tabs",
    body: "Up here, whenever you want them:",
    points: [
      "Tree: plan your passive tree, follow your guide's route level by level, and save versions to compare.",
      "Ascendancies: every ascendancy, and what changed this patch.",
      "Plan: say how long you'll play; get a checklist for the session.",
    ],
  },
  {
    selector: "button[aria-label='Save and sync']",
    title: "6. Keep your setup safe",
    body: "Everything stays in this browser, so save a backup now and then with this button.",
    points: ["Save a file you can restore on any computer.", "Or scan the QR code to carry your character and guide to your phone."],
  },
  {
    selector: ".overlay-link, a.tab[href='#/loot']",
    title: "7. Optional: the Windows app",
    body: "If you'd rather not alt-tab, the free desktop companion works right over the game. Copy and paste works fine without it.",
    points: [
      "One hotkey checks the item under your cursor.",
      "Another opens the chat, your build and your tree over the game.",
      "It follows your level and the passives you take, and ticks them off your guide.",
    ],
  },
  {
    title: "You're set",
    body: "Start by pasting the build guide you follow. Replay this tour any time from the ? at the top.",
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

/** A short spotlight tour, shown once on the first visit and replayable from the top bar's "?" button. */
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
      for (const sel of step.selector?.split(",") ?? []) {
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
    // Not "": a step with nothing to light up must still clear the last step's spotlight.
    let last = "-";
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
  const cardWidth = Math.min(step.points ? 380 : 340, window.innerWidth - 32);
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
        {step.points && (
          <ul className="tour-points">
            {step.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <div className="tour-dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={`tour-dot${i === stepIndex ? " is-on" : i < stepIndex ? " is-done" : ""}`} />
          ))}
        </div>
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
              {stepIndex === 0 ? "Show me" : isLast ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
