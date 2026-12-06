import { href } from "../app/router.ts";
import { HoverDetails } from "../components/PobTooltip.tsx";
import { useJourney } from "../state/journey.tsx";
import { EmptyCharacter, NextToPlan } from "./EmptyCharacter.tsx";

export function SkillsPage({ skill }: { skill?: string | null }) {
  const j = useJourney();
  const c = j.character;
  useEffect(() => {
    if (skill && c) document.getElementById(`skill-${skill}`)?.focus();
  }, [skill, c]);
  if (!c) return <EmptyCharacter />;

  const swap = j.steps.find((s) => s.kind === "gem" && !j.done.includes(s.id));
  const swapIndex = swap ? j.steps.indexOf(swap) + 1 : 0;
  const changed = new Map((j.realDiff?.skills ?? []).filter((c) => c.kind === "supports").map((c) => [c.skill.toLowerCase(), c]));

  return (
    <div className="page">
      <div className="pagehead">
        <h1>Skills</h1>
        <p className="lede">
          Your skills and the support gems linked to each. Supports change how a skill works.
          {c.source === "engine" && " Point at or tap a gem for Path of Building's full details."}
        </p>
      </div>
      {c.skills ? (
        <ul className="skillgroups">
          {c.skills.map((g) => (
            <li
              key={g.group ?? g.skill}
              id={`skill-${g.group ?? g.skill}`}
              tabIndex={-1}
              className={`skillgroup ${g.main ? "is-main" : ""}`}
            >
              <div className="skillgroup-head">
                {g.group !== undefined ? (
                  <HoverDetails request={{ kind: "gem", group: g.group, name: g.skill }} className="skill-name">
                    {g.skill}
                  </HoverDetails>
                ) : (
                  <span className="skill-name">{g.skill}</span>
                )}
                {g.main && <span className="tag">Main skill</span>}
                {g.note && <span className="tag">{g.note}</span>}
                {changed.has(g.skill.toLowerCase()) && (
                  <a className="support-flag" href={href("plan")}>
                    Supports differ from your target
                  </a>
                )}
              </div>
              {g.supports.length > 0 ? (
                <ul className="supports" aria-label={`Supports for ${g.skill}`}>
                  {g.supports.map((s) => {
                    const isSwap = swap?.touches === s;
                    const pill = (
                      <>
                        <i aria-hidden="true" />
                        {s}
                        {isSwap && swap && (
                          <a className="support-flag" href={href("plan", { step: swap.id })}>
                            Swap in step {swapIndex}
                          </a>
                        )}
                      </>
                    );
                    const cls = `support ${isSwap ? "is-swap" : ""}`;
                    return (
                      <li key={s}>
                        {g.group !== undefined ? (
                          <HoverDetails request={{ kind: "gem", group: g.group, name: s }} className={cls}>
                            {pill}
                          </HoverDetails>
                        ) : (
                          <span className={cls}>{pill}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="fix-detail" style={{ marginTop: 6 }}>
                  No supports linked.
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <h2>No skills to show</h2>
          <p>Path of Building couldn't list this build's skill gems.</p>
        </div>
      )}
      <NextToPlan />
    </div>
  );
}
import { useEffect } from "react";
