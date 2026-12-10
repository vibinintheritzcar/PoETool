import { useState } from "react";
import { CHARACTER_FIELDS, clearCharacter, isEmpty, updateCharacter, useCharacter, type Character } from "../character/store.ts";

const show = (c: Character, key: keyof Character) => {
  const v = c[key];
  return Array.isArray(v) ? v.join(", ") : v === undefined ? "" : String(v);
};

/** The player's character. Filled in by the chat; any field can be edited with a click. */
export function CharacterCard() {
  const c = useCharacter();
  const [editing, setEditing] = useState<keyof Character>();
  const [draft, setDraft] = useState("");

  function start(key: keyof Character) {
    setEditing(key);
    setDraft(show(c, key));
  }
  function save() {
    if (editing) updateCharacter({ [editing]: editing === "level" ? (draft ? Number(draft) : "") : draft } as Partial<Character>);
    setEditing(undefined);
  }

  return (
    <section className="char" aria-labelledby="char-title">
      <div className="char-head">
        <h2 id="char-title">{c.name ?? "Your character"}</h2>
        {!isEmpty(c) && (
          <button className="link" onClick={() => confirm("Forget this character?") && clearCharacter()}>
            Clear
          </button>
        )}
      </div>
      {isEmpty(c) && <p className="char-empty">Tell the chat about your character, like "level 52 witch in act 3", or drop a screenshot.</p>}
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
                  {show(c, key) || "–"}
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
