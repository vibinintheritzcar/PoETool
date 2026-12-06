// The AI chat beside every page: its questions and answers, and whether it's open. Each question is
// still one request (D3); the last few questions and answers go with it so follow-ups make sense
// (D38). The conversation stays in this tab (sessionStorage); nothing leaves the browser except the
// request to OpenRouter.
import { useSyncExternalStore } from "react";
import type { AdviceResult } from "./advice.ts";

export interface ChatTurn {
  id: string;
  question: string;
  at: number;
  /** The character it was asked about, or "" for a question with no character open. */
  characterId: string;
  result?: AdviceResult;
  error?: { message: string; settings: boolean };
}

interface ChatState {
  open: boolean;
  turns: ChatTurn[];
}

const TURNS_KEY = "poetool.chat.v1";
const OPEN_KEY = "poetool.chat.open";
const MAX_TURNS = 30;
/** How many earlier questions and answers go with a new question. */
export const HISTORY_TURNS = 3;

function read(): ChatState {
  let turns: ChatTurn[] = [];
  let open = false;
  try {
    const saved = JSON.parse(sessionStorage.getItem(TURNS_KEY) ?? "[]") as unknown;
    if (Array.isArray(saved)) turns = saved.filter((t): t is ChatTurn => !!t && typeof t.id === "string" && typeof t.question === "string");
  } catch {
    // A bad entry only loses the conversation.
  }
  try {
    open = localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    // Starts closed.
  }
  return { open, turns: turns.slice(-MAX_TURNS) };
}

let state = read();
const listeners = new Set<() => void>();

function set(next: ChatState) {
  state = next;
  try {
    sessionStorage.setItem(TURNS_KEY, JSON.stringify(state.turns));
    localStorage.setItem(OPEN_KEY, state.open ? "1" : "0");
  } catch {
    // The chat still works for this page when storage is blocked.
  }
  listeners.forEach((l) => l());
}

export function useChat(): ChatState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function setChatOpen(open: boolean) {
  if (open !== state.open) set({ ...state, open });
}

export function addTurn(turn: ChatTurn) {
  set({ ...state, turns: [...state.turns, turn].slice(-MAX_TURNS) });
}

export function updateTurn(id: string, patch: Partial<ChatTurn>) {
  set({ ...state, turns: state.turns.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
}

export function removeTurn(id: string) {
  set({ ...state, turns: state.turns.filter((t) => t.id !== id) });
}

export function clearChat() {
  set({ ...state, turns: [] });
}

/** The earlier answered questions about this character (or none), oldest first, for a follow-up. */
export function historyFor(turns: ChatTurn[], characterId: string): { question: string; answer: string }[] {
  return turns
    .filter((t) => t.characterId === characterId && t.result?.answer)
    .slice(-HISTORY_TURNS)
    .map((t) => ({ question: t.question.slice(0, 500), answer: (t.result?.answer ?? "").slice(0, 1200) }));
}
