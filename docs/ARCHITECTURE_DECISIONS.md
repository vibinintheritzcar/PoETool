# Audit architecture decisions

These audit decisions refine the historical [decisions log](decisions.md).
The [improvement roadmap](IMPROVEMENT_ROADMAP.md) is the current execution order.

| Decision | Adopted approach | Alternatives and reasoning |
|---|---|---|
| Exact calculations and clear labels | Keep pinned PoB2 and verify three boundaries, native parity, the typed summary, and user-facing scenarios. | A Rust engine or copied formulas require independently maintaining game systems. Current evidence supports keeping upstream PoB2. Runtime parity alone missed UI-level arithmetic. |
| Current build, candidates and progress | Actual stats come from the imported build. Show measured single-candidate previews against that baseline. Marking steps done records progress. | Summing independent effects is invalid for caps, shared paths and competing gear. An exactly recalculated branch is valuable for a later sandbox once serialization and legal combined changes are tested. |
| Local plans first | Start with bounded passive what-ifs that answer one selected objective. Use existing AI for interpretation after measurements. | A broad optimizer and AI-generated gear universe introduce feasibility and ranking problems. Local bounded candidates give testable value and preserve one request per AI question. |
| Persistence and recovery | Keep profile codes in IndexedDB and retain saved live codes during transient failures. Add explicit retries before broader database migration. | Moving every preference into IndexedDB does not resolve loss on restore. Synchronized accounts introduce a backend and identity risks. Record storage boundaries and test newer selections winning. |
| Discovery and economy | Links and user-pasted codes are the near-term discovery handoff. Add documented public economy only with freshness and privacy constraints. | Copying a public ladder index needs data rights, current league coverage and operations. Existing sites already cover browsing. |
| Security and updates | Retain tab-memory credentials and fixed endpoints. Make release gates fail closed on incomplete parity. Prefer scheduled release detection with owner-controlled update and deploy. | A server-side key relay breaks the app's privacy boundary. Auto-merging a version bump can silently degrade imports or calculations. |
