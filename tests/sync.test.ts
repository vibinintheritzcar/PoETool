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
