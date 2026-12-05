// Compiles the engine runtime to WebAssembly inside the pinned Emscripten image.
// Output: packages/engine/wasm/pob-lua.{mjs,wasm}
import { dockerRun, IMAGES } from "./docker.mjs";

dockerRun(IMAGES.emsdk, "/repo", ["bash", "packages/engine/native/build.sh"]);
