import { useEffect, useMemo, useState } from "react";
import { artUrl, findGem, loadGem, loadGems, type GemDetail, type GemSummary } from "../data/gameData.ts";
import { Markup } from "./Markup.tsx";
import "./tooltip.css";

const COLOR_NAME = { r: "str", g: "dex", b: "int", w: "white" } as const;

function costText(cost: Record<string, number> | undefined) {
  if (!cost) return undefined;
  return Object.entries(cost)
    .map(([kind, n]) => `${n} ${kind.replace(/([a-z])([A-Z])/g, "$1 $2")}`)
    .join(", ");
}

function reservationText(res: Record<string, number> | undefined) {
  if (!res) return undefined;
  return Object.entries(res)
    .map(([kind, n]) => (/percent/i.test(kind) ? `${n / 100}% ${kind.replace(/Percent/i, "")}` : `${n} ${kind}`))
    .join(", ");
}

// The export gives quality lines with a placeholder for the number, and how that number scales
// isn't clear from the data, so show what quality improves without a number rather than guess.
function qualityText(line: string) {
  const text = line.replace(/[+-]?\{[^}]+\}%?\s*/g, "").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A skill or support gem's tooltip, at any level. Loads the gem's data on first view. */
export function SkillTooltip({ name, level: startLevel = 1 }: { name: string; level?: number }) {
  const [summary, setSummary] = useState<[string, GemSummary] | null>();
  const [detail, setDetail] = useState<GemDetail>();
  const [level, setLevel] = useState(startLevel);

  useEffect(() => {
    let live = true;
    setDetail(undefined);
    loadGems()
      .then((gems) => {
        const found = findGem(gems, name) ?? null;
        if (!live) return;
        setSummary(found);
        if (found) loadGem(found[1].id).then((d) => live && setDetail(d));
      })
      .catch(() => live && setSummary(null));
    return () => {
      live = false;
    };
  }, [name]);

  const levels = useMemo(() => {
    const keys = new Set<number>();
    for (const k of Object.keys(detail?.levels ?? {})) keys.add(Number(k));
    for (const set of detail?.sets ?? []) for (const k of Object.keys(set.levels ?? {})) keys.add(Number(k));
    return [...keys].sort((a, b) => a - b);
  }, [detail]);
  const maxLevel = levels.at(-1) ?? 1;
  const shown = Math.min(Math.max(level, levels[0] ?? 1), maxLevel);

  if (summary === null) return <p className="tt-missing">No gem called "{name}" in the game data.</p>;
  if (!summary) return <div className="tt tt-gem tt-loading" aria-busy="true" />;

  const [gemName, gem] = summary;
  const at = detail?.levels?.[String(shown)];
  const icon = artUrl(gem.icon);
  const facts = [
    gem.type === "support" ? "Support" : gem.type === "spirit" ? "Spirit gem" : undefined,
    costText(at?.cost) && `Cost: ${costText(at?.cost)}`,
    detail?.costMultiplier && detail.costMultiplier !== 100 && `Cost multiplier: ${detail.costMultiplier}%`,
    reservationText(at?.reservation ?? detail?.reservation) && `Reserves: ${reservationText(at?.reservation ?? detail?.reservation)}`,
    detail?.castTime && `Cast time: ${(detail.castTime / 1000).toFixed(2)} sec`,
    at?.cooldown && `Cooldown: ${(at.cooldown / 1000).toFixed(2)} sec`,
    at?.uses && at.uses > 1 && `Uses: ${at.uses}`,
  ].filter(Boolean) as string[];

  return (
    <article className={`tt tt-gem tt-gem-${COLOR_NAME[gem.color ?? "w"]}`} aria-label={gemName}>
      <header className="tt-head tt-head-gem">
        {icon && <img className="tt-icon" src={icon} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} />}
        <div>
          <h3 className="tt-name">{gemName}</h3>
          {gem.tags?.length ? <p className="tt-base">{gem.tags.join(", ")}</p> : null}
        </div>
      </header>
      <div className="tt-body">
        {levels.length > 1 && (
          <label className="tt-level">
            Level <span className="tt-value">{shown}</span>
            <input
              type="range"
              min={levels[0]}
              max={maxLevel}
              value={shown}
              onChange={(e) => setLevel(Number(e.target.value))}
              aria-label={`${gemName} gem level`}
            />
          </label>
        )}
        {facts.map((f) => (
          <p key={f} className="tt-line tt-dim">
            {f}
          </p>
        ))}
        {(detail?.description || detail?.support) && (
          <>
            <hr className="tt-sep" />
            <p className="tt-line tt-desc">
              <Markup text={(detail.support ?? detail.description)!} />
            </p>
          </>
        )}
        {detail?.sets?.map((set, i) => {
          const lines = [...(set.static ?? []), ...(set.levels?.[String(shown)] ?? [])];
          if (!lines.length) return null;
          return (
            <div key={i}>
              <hr className="tt-sep" />
              {set.label && <p className="tt-line tt-sublabel">{set.label}</p>}
              {lines.map((line, j) => (
                <p key={j} className="tt-line tt-mod tt-mod-explicit">
                  <Markup text={line} />
                </p>
              ))}
            </div>
          );
        })}
        {detail?.sets?.[0]?.quality?.length ? (
          <>
            <hr className="tt-sep" />
            <p className="tt-line tt-sublabel">Quality improves</p>
            {detail.sets[0].quality.map((q, i) => (
              <p key={i} className="tt-line tt-dim">
                <Markup text={qualityText(q)} />
              </p>
            ))}
          </>
        ) : null}
        {!detail && <p className="tt-line tt-dim">Loading…</p>}
      </div>
    </article>
  );
}
