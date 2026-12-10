import { MessagesSquare, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Chat } from "./Chat.tsx";
import { ConnectCard } from "./ConnectCard.tsx";

const OPEN_KEY = "ec.chat.open";
const OPEN_EVENT = "ec-chat-open";

/** Opens the floating chat, e.g. from a "Connect AI" hint. */
export function openChat() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/**
 * Ask anything as a floating chat in the bottom-right corner, like a support chat: a round button
 * that opens a panel over the page. The chat stays mounted while closed, so its history and its
 * "ec-chat-send" listener keep working, and anything sent to it opens the panel.
 */
export function ChatDock({ connected, connectError }: { connected: boolean; connectError?: string }) {
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem(OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(OPEN_KEY, open ? "1" : "0");
    } catch {
      // Private mode: the panel just starts closed next time.
    }
  }, [open]);

  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".tour-layer")) setOpen(false);
    };
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener("ec-chat-send", show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, show);
      window.removeEventListener("ec-chat-send", show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const close = () => setOpen(false);

  return (
    <>
      <div className="chat-dock" id="chat-dock" hidden={!open}>
        {connected ? <Chat onClose={close} /> : <ConnectCard error={connectError} onClose={close} />}
      </div>
      <button
        type="button"
        className={`chat-launcher${open ? " chat-launcher-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="chat-dock"
        aria-label={open ? "Close Ask anything" : "Open Ask anything"}
        title={open ? "Close the chat" : "Ask anything"}
      >
        {open ? <X aria-hidden="true" /> : <MessagesSquare aria-hidden="true" />}
      </button>
    </>
  );
}
