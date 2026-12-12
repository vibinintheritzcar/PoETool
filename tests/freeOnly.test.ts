import assert from "node:assert/strict";
import { test } from "node:test";

const store = new Map<string, string>();
const session = new Map<string, string>();
const storage = (m: Map<string, string>) => ({
  getItem: (k: string) => m.get(k) ?? null,
  setItem: (k: string, v: string) => void m.set(k, v),
  removeItem: (k: string) => void m.delete(k),
  key: (i: number) => [...m.keys()][i] ?? null,
  get length() {
    return m.size;
  },
});
Object.assign(globalThis, {
  localStorage: storage(store),
  sessionStorage: storage(session),
  window: { location: { origin: "http://localhost" }, dispatchEvent: () => true },
});

const { checkFreeOnly, complete, FreeOnlyError, setFreeOnly, setModel } = await import("../src/ai/openrouter.ts");
const { makeBackup, restoreBackup } = await import("../src/sync/backup.ts");

const model = (id: string, inPrice: number, outPrice: number) => ({ id, name: id, inPrice, outPrice, images: true, free: inPrice === 0 && outPrice === 0 });
const LIST = [model("free/one", 0, 0), model("promo/ended:free", 0.2, 0.8), model("paid/two", 0.3, 1.2)];

test("with free models only on, a request is checked against today's prices", async () => {
  setFreeOnly(true);
  await checkFreeOnly("free/one", async () => LIST);
  await assert.rejects(checkFreeOnly("paid/two", async () => LIST), FreeOnlyError, "a paid model");
  await assert.rejects(checkFreeOnly("promo/ended:free", async () => LIST), FreeOnlyError, "a :free name whose price is no longer $0");
  await assert.rejects(checkFreeOnly("gone/model", async () => LIST), FreeOnlyError, "a model OpenRouter no longer lists");
  await assert.rejects(checkFreeOnly("free/one", async () => Promise.reject(new Error("offline"))), FreeOnlyError, "no price list: fail closed");
  setFreeOnly(false);
  await checkFreeOnly("paid/two", async () => Promise.reject(new Error("not even asked")));
});

test("a refused request never reaches OpenRouter's chat endpoint", async (t) => {
  setFreeOnly(true);
  setModel("paid/two");
  session.set("ec.ai.key", "test-placeholder-key");
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(String(url));
    return Response.json({ data: [{ id: "paid/two", name: "Paid", pricing: { prompt: "0.0000003", completion: "0.0000012" }, supported_parameters: ["tools"] }] });
  });
  await assert.rejects(complete([{ role: "user", content: "hi" }]), FreeOnlyError);
  assert.ok(calls.every((u) => !u.includes("/chat/completions")), "only the price list was fetched");
  session.clear();
  setFreeOnly(false);
});

test("restoring a backup never switches free models only off", () => {
  store.clear();
  store.set("ec.character", "{}");
  const backup = makeBackup();
  assert.equal("ec.ai.freeOnly" in backup.data, false, "not carried in backups");
  setFreeOnly(true);
  restoreBackup(backup);
  assert.equal(store.get("ec.ai.freeOnly"), "1");
});
