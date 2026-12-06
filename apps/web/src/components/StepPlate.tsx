import { Check, Circle, CircleDot, Diamond, Eye, Gauge, Gem, Info, Network, RotateCcw, Search, Shirt, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { href } from "../app/router.ts";
import { STATS, describeChange, formatStat, label } from "../data/stats.ts";
import { readLeague, tradeUrl } from "../data/trade.ts";
import type { Part, StatKey, Stats, UpgradeStep } from "../data/types.ts";
import { useJourney } from "../state/journey.tsx";
import { ItemCard } from "./ItemCard.tsx";

const KIND = {
  gear: { icon: Shirt, label: "Gear" },
  gem: { icon: Gem, label: "Skill gem" },
  passive: { icon: Network, label: "Passive tree" },
} as const;

/** The first sentence of a step's reason: enough to see why it matters at a glance. */
const firstSentence = (text: string) => {
  const m = text.match(/^.*?[.!?](?=\s|$)/);
  return m ? m[0] : text;
};

const PART_ICON = { ring: Circle, amulet: Diamond, body: Shirt, gem: Gem, points: CircleDot, notable: Sparkles } as const;

function PartsBox({ parts }: { parts: Part[] }) {
  return (
    <div className="parts">
      <p className="parts-title">You need</p>
      <ul>
        {parts.map((p) => {
          const Icon = PART_ICON[p.icon];
          return (
            <li key={p.name} className={`part tone-${p.tone}`}>
              <span className="part-qty">{p.qty}×</span>
              <span className="part-icon" aria-hidden="true">
                <Icon strokeWidth={1.75} />
              </span>
              <span>
                <span className="part-name">{p.name}</span>
                <span className="part-lines">
                  {p.lines.map((l) => (
                    <span key={l}>{l}</span>
                  ))}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * For a gear step, the item as it would be: the target's item, or yours with the new modifier
 * highlighted, drawn by Path of Building. Other steps (and the example) list what they need.
 */
function StepItem({ step }: { step: UpgradeStep }) {
  const change = step.change?.kind === "item" || step.change?.kind === "fix" ? step.change : null;
  const box = <PartsBox parts={step.parts} />;
  if (!change) return box;
  return (
    <div className="parts-card">
      <ItemCard
        request={{ kind: "change", change }}
        label={<span>{change.kind === "fix" ? `Your ${change.slot.toLowerCase()}, with the new modifier` : "The item to get"}</span>}
        mark={change.kind === "fix" ? change.line : undefined}
        compareLabel="Everything it changes in Path of Building"
        fallback={box}
      />
    </div>
  );
}

/** Opens the official trade site on the item's base (or the unique), in the player's league. */
function TradeNote({ step }: { step: UpgradeStep }) {
  const league = readLeague();
  const [copyStatus, setCopyStatus] = useState("");
  const item = step.trade;
  const mods = step.parts.flatMap((part) => part.lines);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(mods.join("\n"));
      setCopyStatus("Modifiers copied.");
    } catch {
      setCopyStatus("Select the modifier text in this step to copy it.");
    }
  };
  return (
    <div className="inline-note trade-note" role="status">
      <Info aria-hidden="true" />
      <div>
        {item ? (
          <p>
            <a href={tradeUrl(item, league)} target="_blank" rel="noreferrer">
              Search the trade site for {item.name ?? item.type}
            </a>
            {item.name ? "." : ", then add the mods from the parts box as filters."}
          </p>
        ) : (
          <p>
            Search the{" "}
            <a href="https://www.pathofexile.com/trade2" target="_blank" rel="noreferrer">
              official trade site
            </a>{" "}
            for the mods in the parts box.
          </p>
        )}
        <p>
          League: {league} · <a href={href("settings")}>Change league</a>
        </p>
        {mods.length > 0 && (
          <button className="btn btn-small" onClick={copy}>
            Copy modifier text
          </button>
        )}
        {copyStatus && <p role="status">{copyStatus}</p>}
      </div>
    </div>
  );
}

interface StepPlateProps {
  step: UpgradeStep;
  index: number;
  state: "done" | "next" | "later";
  open: boolean;
  onToggle(): void;
  previewing: boolean;
  onPreview(on: boolean): void;
  onDone(): void;
  /** Stats before this step, to describe its changes. */
  before: Stats;
  /** AI steps can be taken out of the plan. */
  onRemove?(): void;
}

export function StepPlate({ step, index, state, open, onToggle, previewing, onPreview, onDone, before, onRemove }: StepPlateProps) {
  const j = useJourney();
  const [note, setNote] = useState(false);
  const Kind = KIND[step.kind];
  const skill =
    step.kind === "gem"
      ? (j.character?.skills?.find((g) => g.main && g.skill === step.touches) ?? j.character?.skills?.find((g) => g.skill === step.touches))
      : undefined;
  const bodyId = `step-${step.id}-body`;
  const changes = (Object.keys(step.effects) as StatKey[])
    .filter((k) => k in STATS)
    .map((k) => {
      const b = before[k] ?? 0;
      const a = step.measurement?.after[k] ?? b + (step.effects[k] ?? 0);
      const big = STATS[k].percent ? Math.abs(a - b) >= 10 : Math.abs(a - b) / Math.max(b, 1) >= 0.1;
      return { k, b, a, big };
    });

  return (
    <article className={`step is-${state} ${open ? "is-open" : ""}`} aria-label={`Step ${index}: ${step.title}`}>
      <button className="step-toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <span className="step-num" aria-hidden="true">
          {state === "done" ? <Check strokeWidth={2.5} /> : index}
        </span>
        <span>
          <span className="step-title">
            <Kind.icon className="step-kind-icon" aria-hidden="true" strokeWidth={2} />
            <span className="sr-only">{Kind.label}: </span>
            {step.title}
            {state === "done" && <span className="sr-only">, done</span>}
            {state === "next" && <span className="sr-only">, do this next</span>}
            {step.source === "ai" && (
              <span className="tag ai-tag" title="Suggested by AI, measured by Path of Building">
                AI
              </span>
            )}
          </span>
          {!open && state !== "done" && <span className="step-short">{firstSentence(step.why)}</span>}
        </span>
        <span className="step-gain">{step.headline}</span>
      </button>

      {open && (
        <div className="step-body" id={bodyId}>
          <div>
            <p className="step-why">{step.why}</p>
            {step.checkNote && (
              <p className="step-check">
                <Gauge aria-hidden="true" strokeWidth={1.75} />
                <span>{step.checkNote}</span>
              </p>
            )}
            <div className="chips" aria-label="What changes">
              {changes.map(({ k, b, a, big }) => (
                <span key={k} className={`chip ${big ? "is-new" : ""}`}>
                  {label(k)}{" "}
                  {STATS[k].percent ? (
                    <>
                      {formatStat(k, b)} → {formatStat(k, a)}
                    </>
                  ) : (
                    <span className={a >= b ? "up" : "down"}>{describeChange(k, b, a)}</span>
                  )}
                </span>
              ))}
            </div>
          </div>
          <StepItem step={step} />
          <div className="step-actions">
            {state !== "done" && step.kind === "gear" && (
              <button className="btn btn-primary" onClick={() => setNote((n) => !n)} aria-expanded={note}>
                <Search aria-hidden="true" />
                Find on trade
              </button>
            )}
            {state !== "done" && step.kind === "passive" && (
              <a className="btn btn-primary" href={href("tree", { focus: String(step.passiveTarget ?? "") })}>
                <Network aria-hidden="true" />
                Show on tree
              </a>
            )}
            {state !== "done" && step.kind === "gem" && (
              <a className="btn btn-primary" href={href("skills", skill ? { skill: String(skill.group ?? skill.skill) } : undefined)}>
                <Gem aria-hidden="true" />
                Show in skills
              </a>
            )}
            {state !== "done" && (
              <button className="btn btn-mark" aria-pressed={previewing} onClick={() => onPreview(!previewing)}>
                <Eye aria-hidden="true" />
                {previewing ? "Stop preview" : "Preview in my build"}
              </button>
            )}
            <button className="btn btn-quiet" onClick={onDone}>
              {state === "done" ? <RotateCcw aria-hidden="true" /> : <Check aria-hidden="true" />}
              {state === "done" ? "Mark as not done" : "Mark as done"}
            </button>
            {onRemove && (
              <button className="btn btn-quiet" onClick={onRemove}>
                <X aria-hidden="true" />
                Remove from plan
              </button>
            )}
          </div>
          {note && <TradeNote step={step} />}
        </div>
      )}
    </article>
  );
}
