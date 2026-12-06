// Typed promise wrapper around the engine worker.
import type { EngineMethods, ParityRow, Request, Response } from "./protocol.ts";

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void; timer?: number };

export class EngineClient {
  readonly #worker: Worker;
  readonly #pending = new Map<number, Pending>();
  #nextId = 1;
  #closed = false;
  onParityProgress?: (row: ParityRow, done: number, of: number) => void;

  constructor() {
    this.#worker = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
    this.#worker.onerror = () => this.terminate(new Error("The calculation engine stopped. Try opening your build again."));
    this.#worker.onmessageerror = () => this.terminate(new Error("The calculation engine could not send its result. Try again."));
    this.#worker.onmessage = (event: MessageEvent<Response>) => {
      const msg = event.data;
      if ("progress" in msg) {
        this.onParityProgress?.(msg.progress, msg.done, msg.of);
        return;
      }
      const pending = this.#pending.get(msg.id);
      if (!pending) return;
      this.#pending.delete(msg.id);
      window.clearTimeout(pending.timer);
      if ("error" in msg) pending.reject(new Error(msg.error));
      else pending.resolve(msg.result);
    };
  }

  call<K extends keyof EngineMethods>(method: K, ...args: Parameters<EngineMethods[K]>): ReturnType<EngineMethods[K]> {
    const id = this.#nextId++;
    const request: Request = { id, method, args };
    return new Promise<unknown>((resolve, reject) => {
      if (this.#closed) {
        reject(new Error("The calculation engine is closed."));
        return;
      }
      const timer =
        method === "loadCode" ? window.setTimeout(() => this.terminate(new Error("POETOOL_ENGINE_TIMEOUT")), 45_000) : undefined;
      this.#pending.set(id, { resolve, reject, timer });
      try {
        this.#worker.postMessage(request);
      } catch (err) {
        this.#pending.delete(id);
        window.clearTimeout(timer);
        reject(err);
      }
    }) as ReturnType<EngineMethods[K]>;
  }

  get closed() {
    return this.#closed;
  }

  terminate(reason = new Error("The calculation engine was closed.")) {
    this.#closed = true;
    this.#worker.terminate();
    for (const { reject, timer } of this.#pending.values()) {
      window.clearTimeout(timer);
      reject(reason);
    }
    this.#pending.clear();
  }
}
