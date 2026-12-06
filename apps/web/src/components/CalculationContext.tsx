import type { BuildView } from "../data/types.ts";

const PRESETS: Record<string, string> = {
  None: "Regular enemy",
  Boss: "Standard boss",
  Pinnacle: "Pinnacle boss",
  Uber: "Uber pinnacle boss",
};
const settingLabel = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (first) => first.toUpperCase());

export function CalculationContext({ character, target }: { character: BuildView; target?: BuildView | null }) {
  const own = character.context;
  const other = target?.context;
  const keys = [...new Set([...Object.keys(own?.overrides ?? {}), ...Object.keys(other?.overrides ?? {})])];
  const differs =
    target &&
    own &&
    other &&
    (character.mainSkill !== target.mainSkill ||
      own.preset !== other.preset ||
      keys.some((key) => own.overrides[key] !== other.overrides[key]));

  function settings(build: BuildView, side: string) {
    const context = build.context;
    return (
      <div>
        <h3>{side}</h3>
        <dl>
          <dt>Main skill</dt>
          <dd>{build.mainSkill ?? "Unknown"}</dd>
          <dt>Enemy preset</dt>
          <dd>{context?.preset ? (PRESETS[context.preset] ?? context.preset) : "Unknown"}</dd>
          <dt>PoB settings / passive tree</dt>
          <dd>{context ? `${context.config} / ${context.passiveTree}` : "Unknown"}</dd>
          {keys.map((key) => {
            const value = context?.overrides[key];
            return (
              <div key={key}>
                <dt>{settingLabel(key)}</dt>
                <dd>
                  {!context
                    ? "Unknown"
                    : value === undefined
                      ? "Default"
                      : typeof value === "boolean"
                        ? value
                          ? "On"
                          : "Off"
                        : String(value)}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    );
  }

  return (
    <details className="plan-disclosure calculation-context">
      <summary>{differs ? "Calculation settings differ" : "Calculation settings"}</summary>
      <p>
        {target
          ? "The comparison uses the settings from each imported build. A measured upgrade keeps your character’s settings."
          : "Measurements use the settings from your imported character."}
      </p>
      <div className="calculation-columns">
        {settings(character, "Your character")}
        {target && settings(target, "Target build")}
      </div>
    </details>
  );
}
