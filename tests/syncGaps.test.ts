import assert from "node:assert/strict";
import { test } from "node:test";
import { CHAT_KEEP, clearMarker, mergeChats, sameChat, stampEntry, withIds, type ChatEntry } from "../src/ai/chatStore.ts";
import { mergeChatField, mergeStamped } from "../src/sync/merge.ts";

const store = new Map<string, string>();
const events: string[] = [];
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
  window: {
    location: { hash: "", search: "" },
    dispatchEvent: (e: Event) => (events.push(e.type), true),
    addEventListener() {},
    removeEventListener() {},
  },
});

const msg = (id: string, at: number, text = id, role: "user" | "assistant" = "user"): ChatEntry => ({ id, at, role, text });

test("two windows' chats keep every message from both, in time order", () => {
  const base = [msg("q1", 1), msg("a1", 2)];
  const companion = [...base, msg("q2", 3), msg("a2", 6)];
  const tab = [...base, msg("q3", 4), msg("a3", 5)];
  const merged = mergeChats(tab, companion);
  assert.deepEqual(merged.map((e) => e.id), ["q1", "a1", "q2", "q3", "a3", "a2"]);
  assert.ok(sameChat(mergeChats(companion, tab), merged), "the same either way round");
});

test("New chat reaches the other window and older messages don't come back", () => {
  const old = [msg("q1", 1), msg("a1", 2)];
  const cleared = [clearMarker(10)];
  assert.deepEqual(mergeChats(old, cleared).map((e) => e.id), [cleared[0].id]);
  const after = mergeChats([...cleared, msg("q2", 11)], [...old, msg("late", 12)]);
  assert.deepEqual(after.map((e) => e.id), [cleared[0].id, "q2", "late"], "a message sent after the clear stays");
});

test("a chat keeps its newest messages, and old saved chats get stable ids", () => {
  const many = Array.from({ length: CHAT_KEEP + 5 }, (_, i) => msg(`m${i}`, i));
  assert.equal(mergeChats(many, []).length, CHAT_KEEP);
  const legacy = [{ role: "user" as const, text: "hi" }, { role: "assistant" as const, text: "hello" }];
  assert.deepEqual(withIds(legacy), withIds(legacy), "the same history gets the same ids in any window");
  assert.equal(mergeChats(legacy, legacy).length, 2, "no duplicates");
  const fresh = stampEntry({ role: "user", text: "x" }, 50);
  assert.equal(fresh.at, 50);
  assert.notEqual(fresh.id, stampEntry({ role: "user", text: "x" }, 50).id);
});

test("the bridge merges a chat both windows changed instead of the newer one winning", () => {
  const local = { state: { h: [msg("q1", 1), msg("mine", 3)] }, ts: { h: 100 } };
  const remote = { state: { h: [msg("q1", 1), msg("theirs", 2)] }, ts: { h: 200 } };
  const r = mergeChatField(mergeStamped(local, remote), local.state.h, remote.state.h, 300);
  assert.deepEqual((r.merged.state.h as ChatEntry[]).map((e) => e.id), ["q1", "theirs", "mine"]);
  assert.ok(r.push, "the bridge lacks this window's message");
  assert.ok(r.take.includes("h"), "this window lacks the other's");
  assert.equal(r.merged.ts.h, 300);
  const same = mergeChatField(mergeStamped(remote, remote), remote.state.h, remote.state.h, 400);
  assert.equal(same.push, false);
  assert.equal(same.take.length, 0);
});

test("a league or ascendancy plan cleared in another window clears here too", async () => {
  const { applyField } = await import("../src/sync/bridge.ts");
  const { getSelectedLeague, setSelectedLeague } = await import("../src/data/prices.ts");
  const { loadPlans, PLANS_EVENT } = await import("../src/ascendancies/plans.ts");
  setSelectedLeague("Hardcore");
  await applyField("l", undefined, {}, false);
  assert.equal(getSelectedLeague(), undefined);

  store.set("ec.ascendancies", JSON.stringify({ Tactician: [1, 2] }));
  events.length = 0;
  await applyField("a", undefined, {}, false);
  assert.equal(store.has("ec.ascendancies"), false);
  assert.deepEqual(loadPlans(), {});
  assert.ok(events.includes(PLANS_EVENT), "an open Ascendancies tab hears about it");
});

test("plan changes start from what's saved, not a stale copy", async () => {
  const { updatePlans, savePlans, PLANS_EVENT } = await import("../src/ascendancies/plans.ts");
  savePlans({ Tactician: [1] });
  // Another window synced a second ascendancy meanwhile; a stale tab then edits Tactician.
  store.set("ec.ascendancies", JSON.stringify({ Tactician: [1], Witchhunter: [7] }));
  updatePlans((saved) => ({ ...saved, Tactician: [1, 2] }));
  assert.deepEqual(JSON.parse(store.get("ec.ascendancies")!), { Tactician: [1, 2], Witchhunter: [7] });
  events.length = 0;
  savePlans({ Tactician: [1, 2], Witchhunter: [7] });
  assert.equal(events.includes(PLANS_EVENT), false, "no event when nothing changed");
});
