// The companion window's routes (#/companion/<tab>), kept apart from the page so tests can read them.

export type CompanionTab = "chat" | "build" | "tree" | "loot";

const ROUTE = /^#\/companion(?:\/(chat|build|tree|loot))?(?:[/?].*)?$/;

/** Is this the companion page (#/companion or #/companion/<tab>)? */
export const isCompanionHash = (hash: string) => ROUTE.test(hash);

/** The tab a companion hash shows; chat when it names none. */
export function companionTabFromHash(hash: string): CompanionTab {
  return (ROUTE.exec(hash)?.[1] as CompanionTab | undefined) ?? "chat";
}

/**
 * Where a link inside the companion window should go. The panels link to the full app's tabs
 * (#/tree, #/loot…); the ones the companion has stay in it, the rest open in the browser.
 */
export function companionHashFor(hash: string): string | undefined {
  const m = /^#\/(loot|build|tree)(?:[/?].*)?$/.exec(hash);
  return m ? `#/companion/${m[1]}` : undefined;
}
