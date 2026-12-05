# Baseline results

Measured on December 5, 2026, from `2fd3f63`, the combined profiles and AI provider
preview. The production branch was at `36189c1`. Open PRs #3, #4, and #5 supplied
additional context. GitHub listed zero open issues at the time of inspection.

| Check | Outcome | Evidence |
|---|---|---|
| `pnpm parity` | Passed | 27/27 fixtures, 24,433 exact comparisons, zero differing values. Both runtimes produced all fixture outputs. |
| `pnpm typecheck` | Passed | Both TypeScript packages checked. |
| `pnpm --filter @poetool/web build` | Passed with size warning | Main JavaScript 633.98 kB, 194.72 kB gzip. Built files include the runtime, bundle, catalog and corpus. |
| `pnpm audit --prod --json` | Passed | Registry advisory response returned zero known production dependency advisories. This check covers package registry advisories. Lua, Docker and upstream assets need separate review. |
| Unit, browser and lint commands | Unavailable | The baseline contains corpus fixtures and CLI runners. No unit, browser or lint script is wired into CI. |
| Headless Chromium import at 390 px | Passed | The level 90 golden Infernalist rendered with life 1,787. The page fit the viewport. Cold click-to-result was 6.11 s over the local Vite server. |
| Two alternative rings on an AI plan | Failed | A mocked provider returned two alternatives for Ring 1. Checking both off changed displayed life from 1,787 to 2,054. A single replacement tested in PoB reached 1,898. |
| Transient failure during saved-build restore | Failed | Aborting the engine bundle download on reload caused the saved character to become null in browser storage. |
| Empty parity directories | Failed | The comparator exited zero and printed “0/0” with both output directories empty. Checked against a temporary copy. |
| Unsupported tree version | Failed with unclear error | A golden code with an unsupported tree version reached a nil calculation result instead of an upgrade message. |
| Signed-in poe.ninja, OpenRouter and OpenCode | Unverified live | Cloud egress denied their domains. Browser checks used local fixtures and mocked AI. |

PoB2 is pinned to v0.23.1. GitHub's latest-release endpoint returned the same tag.
On this host, native LuaJIT booted in 2.95 s and the Node WASM run in 3.79 s.
Median full fixture loads were 445 ms and 862 ms respectively. The WASM run
reported a 430 MiB Lua heap at the end. These figures describe this sequential
run and do not measure peak browser memory or a typical player's hardware.
Asset sizes were about 4.5 MiB for the compressed engine bundle, 416 KiB for the
runtime, and 664 KiB for the raw tree catalog.

Inputs were the committed synthetic builds. The reference is PoB2 at the *same*
release, XML and configuration as the browser engine. This validates runtime
parity for these fixtures. UI mapping, suggestions, gear legality, current game
compatibility and real-character imports require their own checks.
