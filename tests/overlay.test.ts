import assert from "node:assert/strict";
import { test } from "node:test";
import { hotkeyFromKey, hotkeyFromMouse } from "../src/overlay/hotkey.ts";

const key = (code: string, mods: { ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean; key?: string } = {}) =>
  hotkeyFromKey({ code, key: "", ctrlKey: false, altKey: false, shiftKey: false, ...mods });

test("key presses are named the way the overlay app saves them", () => {
  assert.equal(key("KeyD", { ctrlKey: true, shiftKey: true }), "Ctrl+Shift+D");
  assert.equal(key("Digit1", { altKey: true }), "Alt+1");
  assert.equal(key("F2"), "F2");
  assert.equal(key("Numpad5"), "Numpad5");
  assert.equal(key("Backquote", { ctrlKey: true }), "Ctrl+Backquote");
});

test("presses without a physical key code fall back to the character", () => {
  assert.equal(key("", { key: "k", ctrlKey: true, altKey: true }), "Ctrl+Alt+K");
  assert.equal(key("", { key: "F7" }), "F7");
  assert.equal(key("", { key: "Unidentified" }), undefined);
});

test("a modifier on its own waits for the rest of the combination", () => {
  assert.equal(key("ControlLeft", { ctrlKey: true }), undefined);
  assert.equal(key("ShiftRight", { shiftKey: true }), undefined);
  assert.equal(key("AltLeft", { altKey: true }), undefined);
  assert.equal(key("", { key: "Control", ctrlKey: true }), undefined);
});

test("middle, back and forward mouse buttons can be the hotkey; left and right can't", () => {
  const mouse = (button: number, ctrlKey = false) => hotkeyFromMouse({ button, ctrlKey, altKey: false, shiftKey: false });
  assert.equal(mouse(1), "MiddleMouse");
  assert.equal(mouse(3), "Mouse4");
  assert.equal(mouse(4, true), "Ctrl+Mouse5");
  assert.equal(mouse(0), undefined);
  assert.equal(mouse(2), undefined);
});

test("screenshot hotkey: a fresh picture is used, an old one isn't, and a problem is told", async () => {
  const { readShot } = await import("../src/overlay/app.ts");
  const now = 1_000_000;
  assert.deepEqual(readShot({ image: "data:image/jpeg;base64,AAA", at: now - 2000 }, now), { image: "data:image/jpeg;base64,AAA" });
  assert.equal(readShot({ image: "data:image/jpeg;base64,AAA", at: now - 60_000 }, now), undefined);
  assert.deepEqual(readShot({ error: "The picture came out black.", at: now }, now), { error: "The picture came out black." });
  assert.equal(readShot({ image: "https://elsewhere.example/x.jpg", at: now }, now), undefined);
  assert.equal(readShot(undefined, now), undefined);
});

test("the chat warns only when the chosen model is known not to read pictures", async () => {
  const { readsImages } = await import("../src/ai/openrouter.ts");
  const models = [
    { id: "a", name: "A", inPrice: 0, outPrice: 0, images: true },
    { id: "b", name: "B", inPrice: 0, outPrice: 0, images: false },
  ];
  assert.equal(readsImages(models, "a"), true);
  assert.equal(readsImages(models, "b"), false);
  assert.equal(readsImages(models, "unknown"), true);
  assert.equal(readsImages(undefined, "b"), true);
});

test("level-ups from the overlay: well formed and fresh only", async () => {
  const { readLevel } = await import("../src/overlay/app.ts");
  const now = 5_000_000;
  assert.deepEqual(readLevel({ name: "Brakka", class: "Warrior", level: 12, at: now }, now)?.level, 12);
  assert.equal(readLevel({ name: "Brakka", class: "Warrior", level: 12, at: now - 3_600_000 }, now), undefined);
  assert.equal(readLevel({ name: "", class: "Warrior", level: 12 }, now), undefined);
  assert.equal(readLevel({ name: "Brakka", class: "Warrior", level: 101 }, now), undefined);
});
