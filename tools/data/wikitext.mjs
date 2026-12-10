// Turns MediaWiki wikitext from the PoE2 wiki into plain text an AI (or a person) can read.
// Prose, lists and tables are kept; infoboxes, queries and other templates are dropped (item
// stats come from the wiki's data tables instead, see build-wiki.mjs).

// Inline templates whose text we keep: item links, skill links, coloured text, key presses.
const KEEP_LAST = new Set(["c", "color", "colour", "key press", "keypress", "hover"]);
const KEEP_FIRST = new Set(["il", "sl", "item link", "skill link", "questlink", "ql", "pl", "passive link", "al", "area link", "ml", "mod link"]);

const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&amp;/g, "&");

/** Replaces every {{template}} (nested too) with what replace() returns for its inner text. */
function replaceTemplates(text, replace) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf("{{", i);
    if (start < 0) {
      out += text.slice(i);
      break;
    }
    out += text.slice(i, start);
    let depth = 0;
    let j = start;
    for (; j < text.length - 1; j++) {
      if (text[j] === "{" && text[j + 1] === "{") {
        depth++;
        j++;
      } else if (text[j] === "}" && text[j + 1] === "}") {
        depth--;
        j++;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) {
      // Unbalanced: drop the rest of the line.
      const nl = text.indexOf("\n", start);
      i = nl < 0 ? text.length : nl;
      continue;
    }
    out += replace(replaceTemplates(text.slice(start + 2, j - 1), replace));
    i = j + 1;
  }
  return out;
}

function template(inner) {
  const parts = inner.split("|").map((p) => p.trim());
  const name = parts[0].toLowerCase().replace(/_/g, " ");
  const positional = parts.slice(1).filter((p) => !/^[a-z_ ]+=/.test(p));
  if (KEEP_FIRST.has(name)) return positional[0] ?? "";
  if (KEEP_LAST.has(name)) return positional.at(-1) ?? "";
  return "";
}

function links(text) {
  return text
    .replace(/\[\[(?:File|Image|Category|Media):[^\]]*(?:\[\[[^\]]*\]\][^\]]*)*\]\]/gi, "")
    .replace(/\[\[[a-z]{2}:[^\]]*\]\]/g, "")
    .replace(/\[\[([^\]|]+)\|([^\]]*)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/g, "$1")
    .replace(/\[https?:\/\/[^\]]+\]/g, "");
}

function table(block) {
  const rows = [];
  let row = [];
  const cell = (c) => {
    // "style=... | text" → "text"
    const bar = c.indexOf("|");
    const text = bar >= 0 && /=/.test(c.slice(0, bar)) && !/\[\[/.test(c.slice(0, bar)) ? c.slice(bar + 1) : c;
    return text.trim();
  };
  for (const raw of block.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("{|") || line.startsWith("|+")) continue;
    if (line.startsWith("|-") || line.startsWith("|}")) {
      if (row.length) rows.push(row);
      row = [];
      continue;
    }
    if (line.startsWith("!")) row.push(...line.slice(1).split("!!").map(cell));
    else if (line.startsWith("|")) row.push(...line.slice(1).split("||").map(cell));
    else if (row.length && line) row[row.length - 1] += ` ${line.replace(/^\*\s*/, "")}`;
  }
  if (row.length) rows.push(row);
  return rows.map((r) => r.filter(Boolean).join(" | ")).filter(Boolean).join("\n");
}

/** Drops headings whose section is empty (it was all tables from queries, say). */
function dropEmptySections(text) {
  const lines = text.split("\n");
  const depth = (l) => /^(#+) /.exec(l)?.[1].length ?? 0;
  const keep = [];
  for (let i = 0; i < lines.length; i++) {
    const d = depth(lines[i]);
    if (d) {
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      if (j >= lines.length || (depth(lines[j]) && depth(lines[j]) <= d)) continue;
    }
    keep.push(lines[i]);
  }
  return keep.join("\n");
}

export function wikitextToText(wikitext) {
  // Repeat: dropping an empty subsection can leave its parent empty.
  let text = convert(wikitext);
  for (let prev = ""; prev !== text; ) [prev, text] = [text, dropEmptySections(text).replace(/\n{3,}/g, "\n\n").trim()];
  return text;
}

function convert(wikitext) {
  let t = wikitext.replace(/\r\n?/g, "\n");
  t = t.replace(/<!--[\s\S]*?-->/g, "");
  t = t.replace(/<ref[^>]*\/>/gi, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "");
  t = t.replace(/<(noinclude|gallery|math|syntaxhighlight|pre|templatedata)[^>]*>[\s\S]*?<\/\1>/gi, "");
  t = t.replace(/__[A-Z]+__/g, "");
  t = replaceTemplates(t, template);
  t = links(t);
  // Tables: {| … |} (not nested after templates are gone)
  t = t.replace(/^\{\|[\s\S]*?^\|\}/gm, (block) => `\n${table(block)}\n`);
  t = t.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
  t = t.replace(/'''''|'''|''/g, "");
  t = t.replace(/^[*#]+\s*/gm, "- ").replace(/^[:;]+\s*/gm, "");
  t = t.replace(/^(=+)\s*(.*?)\s*\1\s*$/gm, (_, eq, title) => `\n${"#".repeat(Math.min(eq.length, 4))} ${title}`);
  t = decode(t);
  return t
    .split("\n")
    .map((l) => l.replace(/[ \t]{2,}/g, " ").trimEnd())
    .join("\n")
    .replace(/^-\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Stat text from the wiki's data tables: "<br>"-separated, with [[links]]. */
export function statLines(text) {
  if (!text) return [];
  return decode(text)
    .split(/<br\s*\/?>/i)
    .map((l) => links(l).replace(/<[^>]+>/g, "").trim())
    .filter(Boolean);
}

export const SHARDS = 128;

/** FNV-1a: picks a page's shard file. Must match shardOf() in src/data/wikiSnapshot.ts. */
export function shardOf(title) {
  let h = 0x811c9dc5;
  for (let i = 0; i < title.length; i++) {
    h ^= title.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % SHARDS;
}
