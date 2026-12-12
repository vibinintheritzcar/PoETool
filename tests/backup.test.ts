import assert from "node:assert/strict";
import { test } from "node:test";
import { describeBackup, makeBackup, readBackup, restoreBackup } from "../src/sync/backup.ts";

function memory(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    map: m,
  };
}

test("a backup holds the app's data but never the key or the overlay link", () => {
  const s = memory({
    "ec.character": '{"class":"Witch"}',
    "ec.tree": '{"loadouts":[{},{}]}',
    "ec.ai.key": "sk-or-secret",
    "ec.ai.pkce": "x",
    "ec.bridge": "1",
    "ec.bridge.fields": "local tracker",
    "ec.bridge.port": "41938",
    "other.site": "y",
  });
  const b = makeBackup(s, new Date("2026-12-10T00:00:00Z"));
  assert.deepEqual(Object.keys(b.data).sort(), ["ec.character", "ec.tree"]);
  assert.ok(!JSON.stringify(b).includes("sk-or"));
  assert.deepEqual(describeBackup(b), ["Your character", "2 tree loadouts"]);
});

test("restoring reads only our keys back, from a file round trip", () => {
  const text = JSON.stringify({ app: "exile-companion", v: 1, saved: "x", data: { "ec.build": "{}", "ec.ai.key": "sk-or-evil", "evil.key": "1" } });
  const b = readBackup(text)!;
  assert.deepEqual(Object.keys(b.data), ["ec.build"]);
  const s = memory();
  assert.equal(restoreBackup(b, s), 1);
  assert.equal(s.getItem("ec.build"), "{}");
  assert.equal(readBackup("not json"), undefined);
  assert.equal(readBackup('{"app":"other","v":1,"data":{}}'), undefined);
});

test("restore replaces the portable setup and preserves device settings", () => {
  const storage = memory({ "ec.build": "old", "ec.ai.key": "local", "ec.bridge.fields": "here", "other.app": "kept" });
  const backup = makeBackup(memory({ "ec.character": '{"name":"New"}' }));
  restoreBackup(backup, storage);
  assert.deepEqual(Object.fromEntries(storage.map), {
    "ec.character": '{"name":"New"}', "ec.ai.key": "local", "ec.bridge.fields": "here", "other.app": "kept",
  });
});

test("a failed restore rolls back replacements, additions and deletions", () => {
  const before = { "ec.character": "before", "ec.build": "original" };
  const storage = memory(before);
  const set = storage.setItem;
  storage.setItem = (k, v) => {
    if (k === "ec.tree") throw new Error("quota");
    set(k, v);
  };
  const backup = makeBackup(memory({ "ec.character": "after", "ec.league": "New", "ec.tree": "large" }));
  assert.throws(() => restoreBackup(backup, storage), /quota/);
  assert.deepEqual(Object.fromEntries(storage.map), before);
});

test("malformed backup containers, non-string values and unreadable chat are rejected before replacement", () => {
  for (const data of [[], { "unknown": "ignored" }, { "ec.build": "null" }, { "ec.chat": 5 }, { "ec.chat": "{}" }, { "ec.chat": "[null]" }]) {
    assert.equal(readBackup(JSON.stringify({ app: "exile-companion", v: 1, data })), undefined);
  }
});
