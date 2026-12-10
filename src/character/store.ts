// The player's character, kept in this browser. Filled in by talking to the AI (its
// update_character tool), by screenshots, or by editing the card. Never sent to our server.
import { useEffect, useState } from "react";

export interface Character {
  name?: string;
  class?: string;
  ascendancy?: string;
  level?: number;
  /** Where they are: "Act 3", "Interlude", "Maps tier 12"… */
  progress?: string;
  /** Main skills in use. */
  skills?: string[];
  /** What they're aiming for: "reach maps", "make currency"… */
  goal?: string;
  /** Anything else worth remembering: weak spots, budget, build guide. */
  notes?: string;
}

export const CHARACTER_FIELDS: { key: keyof Character; label: string; hint: string }[] = [
  { key: "class", label: "Class", hint: "Witch" },
  { key: "ascendancy", label: "Ascendancy", hint: "Infernalist" },
  { key: "level", label: "Level", hint: "52" },
  { key: "progress", label: "Where", hint: "Act 3, or maps tier 5" },
  { key: "skills", label: "Skills", hint: "Fireball, Flame Wall" },
  { key: "goal", label: "Goal", hint: "Reach maps" },
  { key: "notes", label: "Notes", hint: "Low fire resistance" },
];

const KEY = "ec.character";
const EVENT = "ec-character";

export function getCharacter(): Character {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Character;
  } catch {
    return {};
  }
}

/** Merges the change. Empty strings and empty lists clear a field. */
export function updateCharacter(change: Partial<Character>): Character {
  const next: Record<string, unknown> = { ...getCharacter() };
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined) continue;
    if (v === "" || v === null || (Array.isArray(v) && !v.length)) delete next[k];
    else next[k] = v;
  }
  if (next.level !== undefined) {
    const n = Number(next.level);
    if (Number.isFinite(n) && n >= 1 && n <= 100) next.level = Math.round(n);
    else delete next.level;
  }
  if (typeof next.skills === "string") next.skills = (next.skills as string).split(/,\s*/).filter(Boolean);
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
  return next as Character;
}

export function clearCharacter() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

export const isEmpty = (c: Character) => Object.keys(c).length === 0;

/** One line for prompts and the card's summary. */
export function describe(c: Character): string {
  if (isEmpty(c)) return "Not known yet.";
  return [
    [c.name, c.level && `level ${c.level}`, c.class, c.ascendancy && `(${c.ascendancy})`].filter(Boolean).join(" "),
    c.progress && `at ${c.progress}`,
    c.skills?.length && `skills: ${c.skills.join(", ")}`,
    c.goal && `goal: ${c.goal}`,
    c.notes && `notes: ${c.notes}`,
  ]
    .filter(Boolean)
    .join("; ");
}

export function useCharacter(): Character {
  const [c, setC] = useState(getCharacter);
  useEffect(() => {
    const on = () => setC(getCharacter());
    window.addEventListener(EVENT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return c;
}
