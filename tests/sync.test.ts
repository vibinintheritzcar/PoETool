import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSyncUrl, decodeSyncCode, encodeSyncCode, syncCodeFromHash, type SyncPayload } from "../src/sync/code.ts";

test("sync code round-trips character, league, pobb.in guide and ascendancy plans", () => {
  const payload: SyncPayload = {
    v: 1,
    c: { name: "Exile", class: "Witch", ascendancy: "Blood Mage", level: 74, skills: ["Spark", "Flame Wall"] },
    l: "Dawn of the Hunt",
    g: "https://pobb.in/dArRc64TCxWo",
    a: { "Blood Mage": [1, 2, 3] },
  };
  const code = encodeSyncCode(payload);
  assert.ok(/^[A-Za-z0-9_-]+$/.test(code), "base64url safe");
  assert.deepEqual(decodeSyncCode(code), payload);

  const url = buildSyncUrl("https://poe2.ritzcar.dev", "/", payload);
  const hash = new URL(url).hash;
  assert.equal(syncCodeFromHash(hash), code);
});

test("sync code rejects malformed or wrong-version payloads", () => {
  assert.equal(decodeSyncCode("not-valid-base64!!!"), undefined);
  assert.equal(decodeSyncCode(btoa(JSON.stringify({ v: 99 }))), undefined);
  assert.equal(syncCodeFromHash("#/loot"), undefined);
});

test("a sync link asks only when it would overwrite something on this device", async (t) => {
  const store = new Map<string, string>();
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    },
    window: Object.assign(globalThis.window ?? {}, { dispatchEvent: () => true, addEventListener() {}, removeEventListener() {} }),
  });
  const { syncWouldReplace } = await import("../src/sync/code.ts");
  const link: SyncPayload = { v: 1, c: { class: "Witch", ascendancy: "Blood Mage", level: 74 } };

  // A fresh device: nothing to lose, so no question.
  assert.deepEqual(syncWouldReplace(link), []);

  // A device with another character: the dialog says whose character goes.
  store.set("ec.character", JSON.stringify({ class: "Monk", ascendancy: "Invoker", level: 62 }));
  const changes = syncWouldReplace(link);
  assert.equal(changes.length, 1);
  assert.match(changes[0], /Monk · Invoker, level 62.*Witch · Blood Mage, level 74/);

  // The same character again: nothing changes, no question.
  store.set("ec.character", JSON.stringify(link.c));
  assert.deepEqual(syncWouldReplace(link), []);

  const { applySyncPayload } = await import("../src/sync/code.ts");
  const guide = { code: "original", source: "https://pobb.in/dArRc64TCxWo", added: "yesterday" };
  const saved = JSON.stringify({ guide, stage: 2, version: "late", ticks: ["node:1"], via: { "node:1": ["node:1"] } });
  store.set("ec.build", saved);
  const again: SyncPayload = { v: 1, g: guide.source + "/raw" };
  assert.deepEqual(syncWouldReplace(again), []);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ code: "replacement" }));
  assert.equal(await applySyncPayload(again), false);
  assert.equal(store.get("ec.build"), saved);
  assert.equal(fetch.mock.callCount(), 0);
  const next: SyncPayload = { v: 1, g: "https://pobb.in/anotherGuide" };
  assert.deepEqual(syncWouldReplace(next), ["Your Build guide is replaced"]);
  assert.equal(await applySyncPayload(next), true);
  assert.equal(JSON.parse(store.get("ec.build")!).via, undefined);
  assert.deepEqual(JSON.parse(store.get("ec.build")!).ticks, []);
});
