// Naming the hotkey a player presses in the overlay window (#/overlay). The overlay app checks
// the name (overlay/src-tauri/src/settings.rs, check_hotkey) and saves it.

/**
 * The hotkey name for a key press, e.g. "Ctrl+Shift+D" (the overlay app checks it), or none for a
 * lone modifier. Uses the physical key (`code`); presses without one (some on-screen keyboards and
 * remapping tools) fall back to the letter, digit or F key in `key`.
 */
export function hotkeyFromKey(e: Pick<KeyboardEvent, "code" | "key" | "ctrlKey" | "altKey" | "shiftKey">): string | undefined {
  if (/^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/.test(e.code) || ["Control", "Alt", "Shift", "Meta"].includes(e.key)) return undefined;
  const key = e.code
    ? e.code.replace(/^Key([A-Z])$/, "$1").replace(/^Digit(\d)$/, "$1")
    : /^([a-z0-9]|F\d{1,2})$/i.test(e.key)
      ? e.key.toUpperCase()
      : undefined;
  return key && modifiers(e) + key;
}

/** The hotkey name for a mouse press: middle, back (mouse 4) or forward (mouse 5); none for left and right. */
export function hotkeyFromMouse(e: Pick<MouseEvent, "button" | "ctrlKey" | "altKey" | "shiftKey">): string | undefined {
  const button = ({ 1: "MiddleMouse", 3: "Mouse4", 4: "Mouse5" } as Record<number, string>)[e.button];
  return button && modifiers(e) + button;
}

function modifiers(e: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean }) {
  return `${e.ctrlKey ? "Ctrl+" : ""}${e.altKey ? "Alt+" : ""}${e.shiftKey ? "Shift+" : ""}`;
}
