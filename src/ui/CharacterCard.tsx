import { Pencil, Trash2, UserRound } from "lucide-react";
import { GemTip } from "./GemTip.tsx";
import { useState } from "react";
import { CHARACTER_FIELDS, clearCharacter, isEmpty, updateCharacter, useCharacter, type Character } from "../character/store.ts";
import { HelpTip } from "./HelpTip.tsx";

const show = (c: Character, key: keyof Character) => {
  const v = c[key];
  return Array.isArray(v) ? v.join(", ") : v === undefined ? "" : String(v);
};

/** The player's character. Filled in by the chat; any field can be edited with a click. */
export function CharacterCard() {
  const c = useCharacter();
  const [editing, setEditing] = useState<keyof Character>();
  const [draft, setDraft] = useState("");
  const empty = isEmpty(c);
  const title = [c.class, c.ascendancy].filter(Boolean).join(" · ");
  const skills = show(c, "skills");
  const mainSkill = skills.split(",")[0]?.trim() ?? "";
  const chips = [c.level ? `Level ${c.level}` : "", mainSkill, show(c, "progress")].filter(Boolean);

  function start(key: keyof Character) {
    setEditing(key);
    setDraft(show(c, key));
  }
  function save() {
    if (editing) updateCharacter({ [editing]: editing === "level" ? (draft ? Number(draft) : "") : draft } as Partial<Character>);
    setEditing(undefined);
  }

  const fields = (
    <dl className="char-fields">
      {CHARACTER_FIELDS.map(({ key, label, hint }) => (
        <div key={key} className="char-field">
          <dt>{label}</dt>
          <dd>
            {editing === key ? (
              <input
                autoFocus
                value={draft}
                placeholder={hint}
                inputMode={key === "level" ? "numeric" : undefined}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={save}
                onKeyDown={(e) => {
                  if (e.key === "Enter") save();
                  if (e.key === "Escape") setEditing(undefined);
                }}
                aria-label={label}
              />
            ) : (
              <button className={`char-value${show(c, key) ? "" : " char-unset"}`} onClick={() => start(key)} aria-label={`Edit ${label}`}>
                <span className="char-value-text">{show(c, key) || `e.g. ${hint}`}</span>
                <Pencil size={12} className="char-edit-icon" aria-hidden="true" />
              </button>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );

  return (
    <section className="pane char" aria-labelledby="char-title">
      <div className="pane-head">
        <h2 className="pane-title" id="char-title">
          <UserRound aria-hidden="true" />
          {c.name ?? "Your character"}
        </h2>
        <div className="pane-tools">
          <HelpTip
            align="right"
            label="About Your character"
            text='Click any field to edit, or just tell the chat (e.g. "level 52 witch in act 3") or drop a screenshot. Saved only in this browser.'
          />
          {!empty && (
            <button className="icon-btn" onClick={() => confirm("Forget this character?") && clearCharacter()} aria-label="Forget this character" title="Forget this character">
              <Trash2 aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {empty ? (
        fields
      ) : (
        <>
          <div className="char-summary">
            <p className="char-class">{title || "Class not set"}</p>
            {chips.length > 0 && (
              <div className="char-chips">
                {chips.map((chip) =>
                  chip === mainSkill ? (
                    <GemTip key={chip} name={chip}>
                      <span>{chip}</span>
                    </GemTip>
                  ) : (
                    <span key={chip}>{chip}</span>
                  ),
                )}
              </div>
            )}
          </div>
          <details className="char-more">
            <summary>Edit details</summary>
            {fields}
          </details>
        </>
      )}
    </section>
  );
}
