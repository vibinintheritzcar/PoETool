// Where the chat keeps its history (this browser's localStorage), shared by the chat and the
// overlay bridge (src/sync/bridge.ts), which syncs it between the companion window and a linked tab.

export const CHAT_STORE = "ec.chat";
/** The bridge replaced the saved chat: an open chat should show it. */
export const CHAT_SYNC_EVENT = "ec-chat-store";
/** The chat saved a change: the bridge sends it on. */
export const CHAT_SAVED_EVENT = "ec-chat-saved";
