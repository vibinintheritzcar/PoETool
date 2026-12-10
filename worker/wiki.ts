// The PoE2 wiki (poe2wiki.net, CC BY-NC-SA 3.0): search, and a page's plain text for the AI to
// read. Answers always link back to the page.

const API = "https://www.poe2wiki.net/api.php";
const UA = { "User-Agent": "Exile Companion (https://poe2.ritzcar.dev)" };
export const WIKI_TTL = 60 * 60 * 6;
const MAX_TEXT = 6000;

export interface WikiHit {
  title: string;
  snippet: string;
  url: string;
}

export interface WikiPage {
  title: string;
  url: string;
  text: string;
  truncated: boolean;
}

const pageUrl = (title: string) => `https://www.poe2wiki.net/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
const stripHtml = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#039;/g, "'");

async function api<T>(params: Record<string, string>): Promise<T> {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  const res = await fetch(url, { headers: UA, cf: { cacheEverything: true, cacheTtl: WIKI_TTL } });
  const type = res.headers.get("Content-Type") ?? "";
  if (!res.ok || !type.includes("json")) throw new Error(`wiki ${res.status} ${type.split(";")[0]}`);
  return res.json() as Promise<T>;
}

export async function search(query: string): Promise<WikiHit[]> {
  const data = await api<{ query?: { search?: { title: string; snippet: string }[] } }>({
    action: "query",
    list: "search",
    srsearch: query,
    srlimit: "5",
  });
  return (data.query?.search ?? []).map((hit) => ({ title: hit.title, snippet: stripHtml(hit.snippet), url: pageUrl(hit.title) }));
}

export async function page(title: string): Promise<WikiPage | undefined> {
  const data = await api<{ query?: { pages?: { title: string; missing?: boolean; extract?: string }[] } }>({
    action: "query",
    prop: "extracts",
    explaintext: "1",
    redirects: "1",
    titles: title,
  });
  const p = data.query?.pages?.[0];
  if (!p || p.missing || !p.extract) return undefined;
  const text = p.extract.replace(/\n{3,}/g, "\n\n").trim();
  return { title: p.title, url: pageUrl(p.title), text: text.slice(0, MAX_TEXT), truncated: text.length > MAX_TEXT };
}
