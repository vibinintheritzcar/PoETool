// Engine lab: the M0 checks (boot timings, corpus loads, parity with native PoB2) for development.
import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { LoadResult, ParityRow } from "../engine/protocol.ts";
import { useJourney } from "../state/journey.tsx";
import { TreeView } from "../tree/TreeView.tsx";

const ms = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);
const prettyName = (name: string) => name.replace(/^\d+-/, "").replace(/-/g, " ");

export function LabPage() {
  const j = useJourney();
  const [corpus, setCorpus] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const [loaded, setLoaded] = useState<LoadResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parity, setParity] = useState<ParityRow[]>([]);
  const [parityTotal, setParityTotal] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let live = true;
    j.getEngine()
      .then(async (engine) => {
        engine.onParityProgress = (row, _done, of) => {
          setParityTotal(of);
          setParity((rows) => [...rows, row]);
        };
        const names = await engine.call("corpusNames");
        if (!live) return;
        setCorpus(names);
        setSelected(names[0] ?? "");
      })
      .catch((err: Error) => setError(err.message));
    return () => {
      live = false;
    };
  }, [j.getEngine]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message.split("\n")[0]! : String(err));
    } finally {
      setBusy(false);
    }
  };

  const ready = j.engine === "ready" && !busy;
  const matched = parity.filter((r) => !r.error && r.diffs === 0).length;
  const parityDone = parity.length > 0 && parity.length === parityTotal;
  const boot = j.bootInfo;

  return (
    <div className="lab">
      <div className="lab-side">
        <div className="pagehead" style={{ marginBottom: 0 }}>
          <h1 style={{ fontSize: "var(--fs-xl)" }}>Engine lab</h1>
          <p className="lede">Developer checks for the calculation engine. Not part of the player-facing app.</p>
        </div>

        <section className="plate">
          <h2 className="section-title">Engine</h2>
          {j.engine === "booting" && <p className="lede">Downloading and starting PoB2…</p>}
          {j.engine === "error" && <p className="field-error">The engine failed to start. {error}</p>}
          {boot && (
            <dl>
              <div><dt>Download</dt><dd>{ms(boot.downloadMs)}</dd></div>
              <div><dt>Boot</dt><dd>{ms(boot.bootMs)}</dd></div>
              <div><dt>Live Lua heap</dt><dd>{Math.round(boot.heapMb)} MB</dd></div>
              <div><dt>PoB2</dt><dd>{boot.pobVersion}</dd></div>
            </dl>
          )}
        </section>

        <section className="plate">
          <h2 className="section-title">Load a golden build</h2>
          <div className="lab-row">
            <select value={selected} onChange={(e) => setSelected(e.target.value)} disabled={!corpus.length} aria-label="Golden build">
              {corpus.map((name) => (
                <option key={name} value={name}>
                  {prettyName(name)}
                </option>
              ))}
            </select>
            <button
              className="btn"
              disabled={!ready || !selected}
              onClick={() => run(async () => setLoaded(await (await j.getEngine()).call("loadCorpus", selected)))}
            >
              Load
            </button>
          </div>
          {loaded && (
            <p className="lede" style={{ marginTop: 8 }}>
              {loaded.summary.ascendancy}, level {loaded.summary.level}, {loaded.summary.mainSkill}: calculated in {ms(loaded.ms)}
            </p>
          )}
          {error && <p className="field-error">{error}</p>}
        </section>

        <section className="plate">
          <h2 className="section-title">Parity with native PoB2</h2>
          <p className="section-lede">Runs every golden build here and compares each output value with native LuaJIT PoB2.</p>
          <button
            className="btn"
            disabled={!ready}
            onClick={() =>
              run(async () => {
                setParity([]);
                await (await j.getEngine()).call("parity");
              })
            }
          >
            {parity.length && !parityDone ? `Running ${parity.length} of ${parityTotal}` : "Run parity check"}
          </button>
          {parity.length > 0 && (
            <>
              <p style={{ fontWeight: 700, margin: "10px 0 6px", color: parityDone && matched === parity.length ? "var(--gain)" : undefined }}>
                {matched} of {parity.length} builds identical
              </p>
              <ul className="parity-list">
                {parity.map((r) => {
                  const bad = !!(r.error || r.diffs);
                  return (
                    <li key={r.name} className={bad ? "bad" : "good"} title={r.error ?? r.firstDiff ?? `${r.exact}/${r.total} values identical`}>
                      {bad ? <X aria-label="Differs" /> : <Check aria-label="Identical" />}
                      <span className="name">{prettyName(r.name)}</span>
                      <span className="num">{r.error ? "error" : `${r.total} values`}</span>
                      <span className="num">{ms(r.ms)}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>
      <div className="lab-stage">
        <TreeView allocated={loaded?.nodes ?? null} search={search} showFps />
        <div className="tree-tools">
          <label className="tree-search">
            <span className="sr-only">Search passives</span>
            <input placeholder="Search passives" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        </div>
      </div>
    </div>
  );
}
