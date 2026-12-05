// Thin bridge over the Emscripten module: boots PoB2 inside Lua (WebAssembly) and
// exposes string-in/string-out calls. Works in browsers, workers and Node.

export interface PobLuaModule {
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: Uint8Array | string): void;
    chdir(path: string): void;
  };
  HEAPU8: Uint8Array;
  _pt_init(): number;
  _pt_dofile(pathPtr: number): number;
  _pt_call(namePtr: number, payloadPtr: number, payloadLen: number): number;
  _pt_result(): number;
  _pt_result_len(): number;
  _pt_memory_kb(): number;
  _malloc(size: number): number;
  _free(ptr: number): void;
}

export interface CreateOptions {
  locateFile?: (file: string) => string;
  wasmBinary?: ArrayBuffer | Uint8Array;
  print?: (text: string) => void;
  printErr?: (text: string) => void;
}

export type CreatePobLua = (options?: CreateOptions) => Promise<PobLuaModule>;

/** A file of the PoB2 tree, relative to the PoB2 checkout root (e.g. "src/Launch.lua"). */
export interface PobFile {
  path: string;
  data: Uint8Array;
}

export class PobError extends Error {
  override name = "PobError";
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class PobEngine {
  readonly #m: PobLuaModule;

  private constructor(module: PobLuaModule) {
    this.#m = module;
  }

  /** Writes PoB2's files into the in-memory filesystem and boots PoB2 headless. */
  static async boot(create: CreatePobLua, files: Iterable<PobFile>, hostLua: string, options: CreateOptions = {}): Promise<PobEngine> {
    const m = await create(options);
    const dirs = new Set<string>();
    for (const file of files) {
      const full = `/pob/${file.path}`;
      const dir = full.slice(0, full.lastIndexOf("/"));
      if (!dirs.has(dir)) {
        m.FS.mkdirTree(dir);
        dirs.add(dir);
      }
      m.FS.writeFile(full, file.data);
    }
    m.FS.mkdirTree("/engine");
    m.FS.writeFile("/engine/host.lua", hostLua);
    m.FS.chdir("/pob/src");

    const engine = new PobEngine(m);
    if (m._pt_init() !== 0) throw new PobError("Failed to create Lua state");
    const status = engine.#withBytes(encoder.encode("/engine/host.lua"), (ptr) => m._pt_dofile(ptr));
    if (status !== 0) throw new PobError(engine.#result());
    return engine;
  }

  /** Calls `poetool.<name>(payload)` inside the engine and returns its string result. */
  call(name: string, payload = ""): string {
    const m = this.#m;
    const status = this.#withBytes(encoder.encode(name), (namePtr) => {
      const bytes = encoder.encode(payload);
      return this.#withBytes(bytes, (payloadPtr) => m._pt_call(namePtr, payloadPtr, bytes.length));
    });
    const result = this.#result();
    if (status !== 0) throw new PobError(result);
    return result;
  }

  /** Lua heap size in KB. */
  memoryKb(): number {
    return this.#m._pt_memory_kb();
  }

  #withBytes<T>(bytes: Uint8Array, fn: (ptr: number) => T): T {
    const m = this.#m;
    const ptr = m._malloc(bytes.length + 1);
    m.HEAPU8.set(bytes, ptr); // read HEAPU8 fresh each time: memory growth replaces it
    m.HEAPU8[ptr + bytes.length] = 0;
    try {
      return fn(ptr);
    } finally {
      m._free(ptr);
    }
  }

  #result(): string {
    const m = this.#m;
    const ptr = m._pt_result();
    return decoder.decode(m.HEAPU8.subarray(ptr, ptr + m._pt_result_len()));
  }
}
