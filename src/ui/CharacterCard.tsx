import { Pencil, Trash2, UserRound } from "lucide-react";
import { GemTip } from "./GemTip.tsx";
import { useEffect, useState } from "react";
import { FALLBACK_CLASSES, loadClassChoices, matchClass, type ClassChoice } from "../character/classes.ts";
import { CHARACTER_FIELDS, clearCharacter, isEmpty, updateCharacter, useCharacter, type Character } from "../character/store.ts";
import { HelpTip } from "./HelpTip.tsx";

const show = (c: Character, key: keyof Character) => {
  const v = c[key];
  return Array.isArray(v) ? v.join(", ") : v === undefined ? "" : String(v);
};

/**
 * Class and ascendancy are picked from lists: the ascendancy list opens once a class is picked and
 * holds only that class's ascendancies. A value the chat wrote that isn't in the list stays shown.
 */
function ClassPickers({ c, onEdit }: { c: Character; onEdit: () => void }) {
  const [list, setList] = useState<ClassChoice[]>(FALLBACK_CLASSES);
  useEffect(() => {
    let live = true;
    void loadClassChoices().then((l) => live && setList(l));
    return () => {
      live = false;
    };
  }, []);
  const m = matchClass(list, c.class, c.ascendancy);
  const choice = list.find((x) => x.className === m.class);
  const ascendancies = choice?.ascendancies ?? [];
  const oddClass = m.class && !choice ? m.class : undefined;
  const oddAsc = m.ascendancy && !ascendancies.includes(m.ascendancy) ? m.ascendancy : undefined;
  return (
    <>
      <div className="char-field">
        <dt>
          <label htmlFor="char-class">Class</label>
        </dt>
        <dd>
          <select
            id="char-class"
            className={`char-select${m.class ? "" : " char-unset"}`}
            value={m.class ?? ""}
            onChange={(e) => {
              const next = list.find((x) => x.className === e.target.value);
              // A new class clears an ascendancy that isn't one of its own.
              const keep = next && m.ascendancy && next.ascendancies.includes(m.ascendancy) ? m.ascendancy : "";
              onEdit();
              updateCharacter({ class: e.target.value, ascendancy: keep } as Partial<Character>);
            }}
          >
            <option value="">Choose a class</option>
            {oddClass && <option value={oddClass}>{oddClass}</option>}
            {list.map((x) => (
              <option key={x.className} value={x.className}>
                {x.className}
              </option>
            ))}
          </select>
        </dd>
      </div>
      <div className="char-field">
        <dt>
          <label htmlFor="char-ascendancy">Ascendancy</label>
        </dt>
        <dd>
          <select
            id="char-ascendancy"
            className={`char-select${m.ascendancy ? "" : " char-unset"}`}
            value={m.ascendancy ?? ""}
            disabled={!choice && !oddAsc}
            title={choice ? undefined : "Choose a class first"}
            onChange={(e) => {
              onEdit();
              updateCharacter({ ascendancy: e.target.value } as Partial<Character>);
            }}
          >
            <option value="">{choice ? "Not yet" : "Choose a class first"}</option>
            {oddAsc && <option value={oddAsc}>{oddAsc}</option>}
            {ascendancies.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </dd>
      </div>
    </>
  );
}

/** The player's character. Filled in by the chat; any field can be edited with a click. */
export function CharacterCard() {
  const c = useCharacter();
  const [editing, setEditing] = useState<keyof Character>();
  const [draft, setDraft] = useState("");
  // Fields the player is filling in stay open once the card stops being empty (else picking a
  // class would fold the card away before the ascendancy could be picked).
  const [open, setOpen] = useState(false);
  const empty = isEmpty(c);
  const title = [c.class, c.ascendancy].filter(Boolean).join(" · ");
  const skills = show(c, "skills");
  const mainSkill = skills.split(",")[0]?.trim() ?? "";
  const chips = [c.level ? `Level ${c.level}` : "", mainSkill, show(c, "progress")].filter(Boolean);

  function start(key: keyof Character) {
    setOpen(true);
    setEditing(key);
    setDraft(show(c, key));
  }
  function save() {
    if (editing) updateCharacter({ [editing]: editing === "level" ? (draft ? Number(draft) : "") : draft } as Partial<Character>);
    setEditing(undefined);
  }

  const fields = (
    <dl className="char-fields">
      <ClassPickers c={c} onEdit={() => setOpen(true)} />
      {CHARACTER_FIELDS.filter(({ key }) => key !== "class" && key !== "ascendancy").map(({ key, label, hint }) => (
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
          <details className="char-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
            <summary>Edit details</summary>
            {fields}
          </details>
        </>
      )}
    </section>
  );
}
