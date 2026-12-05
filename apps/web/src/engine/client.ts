// Typed promise wrapper around the engine worker.
import type { EngineMethods, ParityRow, Request, Response } from "./protocol.ts";

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

export class EngineClient {
  readonly #worker: Worker;
  readonly #pending = new Map<number, Pending>();
  #nextId = 1;
  onParityProgress?: (row: ParityRow, done: number, of: number) => void;

  constructor() {
    this.#worker = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
    this.#worker.onmessage = (event: MessageEvent<Response>) => {
      const msg = event.data;
      if ("progress" in msg) {
        this.onParityProgress?.(msg.progress, msg.done, msg.of);
        return;
      }
      const pending = this.#pending.get(msg.id);
      if (!pending) return;
      this.#pending.delete(msg.id);
      if ("error" in msg) pending.reject(new Error(msg.error));
      else pending.resolve(msg.result);
    };
  }

  call<K extends keyof EngineMethods>(method: K, ...args: Parameters<EngineMethods[K]>): ReturnType<EngineMethods[K]> {
    const id = this.#nextId++;
    const request: Request = { id, method, args };
    return new Promise<unknown>((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#worker.postMessage(request);
    }) as ReturnType<EngineMethods[K]>;
  }

  terminate() {
    this.#worker.terminate();
  }
}
