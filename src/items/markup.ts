// The game writes keywords in its text as [Keyword] or [Keyword|shown text]. This splits a string
// into plain text and keyword pieces, and also marks rolled ranges like "+12(10-19)".

export type Piece =
  | { kind: "text"; text: string }
  | { kind: "keyword"; id: string; text: string }
  | { kind: "range"; text: string };

const TOKEN = /\[([^\]|]+)(?:\|([^\]]+))?\]|\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;

export function splitMarkup(input: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of input.matchAll(TOKEN)) {
    if (m.index > last) out.push({ kind: "text", text: input.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: "keyword", id: m[1], text: m[2] ?? m[1] });
    else out.push({ kind: "range", text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < input.length) out.push({ kind: "text", text: input.slice(last) });
  return out;
}

/** The text without markup, as the game shows it. Ranges are kept. */
export const plainText = (input: string) =>
  splitMarkup(input)
    .map((p) => p.text)
    .join("");
