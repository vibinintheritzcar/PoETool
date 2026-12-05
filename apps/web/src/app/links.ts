// Where feedback goes. Edit these two lines; nothing else needs to change.
export const REPO_URL = "https://github.com/vibinintheritzcar/PoETool";
export const POE_NINJA_URL = "https://poe.ninja/poe2";

/** The guild's Discord invite or feedback channel link. Null hides the Discord option. */
export const DISCORD_URL: string | null = null;

export type FeedbackKind = "wrong-number" | "missing" | "adjust";

export const versionLine = () => `POETool ${__APP_VERSION__}, Path of Building ${__POB_VERSION__}`;

/** A new GitHub issue from one of the repo's forms, with the page and versions filled in. */
export function issueUrl(kind: FeedbackKind, page: string): string {
  const q = new URLSearchParams({ template: `${kind}.yml`, page, version: versionLine() });
  return `${REPO_URL}/issues/new?${q.toString()}`;
}
