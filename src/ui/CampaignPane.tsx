import { Flag } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { loadCampaign, type Campaign } from "../data/wikiSnapshot.ts";
import { campaignGroups, campaignTotals, toggleCampaign } from "../tree/campaign.ts";
import { updateTreeState, type TreeState } from "../tree/store.ts";
import { HelpTip } from "./HelpTip.tsx";

/**
 * Every permanent character bonus the campaign hands out (passive points, Spirit, resistances,
 * picks), as a checklist next to the tree. Ticking them sets the tree's quest points.
 */
export function CampaignPane({ state }: { state: TreeState }) {
  const [campaign, setCampaign] = useState<Campaign | null>();
  useEffect(() => {
    loadCampaign().then(setCampaign, () => setCampaign(null));
  }, []);
  const ticked = state.campaign ?? [];
  const groups = useMemo(() => (campaign ? campaignGroups(campaign.bonuses) : []), [campaign]);
  const totals = useMemo(() => (campaign ? campaignTotals(campaign.bonuses, ticked) : undefined), [campaign, ticked]);
  if (campaign === null) return null;

  const toggle = (id: string) => {
    if (!campaign) return;
    updateTreeState((s) => {
      const next = toggleCampaign(campaign.bonuses, s.campaign ?? [], id);
      return { ...s, campaign: next, questPoints: campaignTotals(campaign.bonuses, next).points };
    });
  };
  const setAll = (on: boolean) => {
    if (!campaign) return;
    const next = on ? campaign.bonuses.filter((b) => !b.legacy).map((b) => b.id) : [];
    updateTreeState((s) => ({ ...s, campaign: next, questPoints: campaignTotals(campaign.bonuses, next).points }));
  };
  const current = groups.filter((g) => !g.legacy);
  const legacy = groups.filter((g) => g.legacy);
  const list = (gs: typeof groups) =>
    gs.map((g) => (
      <div key={`${g.group}-${g.legacy}`} className="campaign-group">
        <h3 className="campaign-act">{g.group}</h3>
        <ul>
          {g.bonuses.map((b) => (
            <li key={b.id}>
              <label className={`campaign-item${ticked.includes(b.id) ? " is-done" : ""}`}>
                <input type="checkbox" checked={ticked.includes(b.id)} onChange={() => toggle(b.id)} />
                <span className="campaign-reward">
                  {b.reward}
                  {b.choice && <em className="campaign-pick"> · you pick</em>}
                </span>
                <span className="campaign-where">
                  {b.area}: {b.objective}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    ));

  return (
    <section className="pane campaign" aria-labelledby="campaign-title">
      <div className="pane-head">
        <h2 className="pane-title" id="campaign-title">
          <Flag aria-hidden="true" />
          Campaign bonuses
        </h2>
        <HelpTip
          label="About campaign bonuses"
          align="left"
          text="Every permanent bonus the campaign gives your character: passive points, Spirit, resistances and the rewards where you pick one. Tick the ones you have; ticking sets your quest points on the tree. Read from the wiki's list of quest rewards, which the site refreshes weekly."
        />
        {totals && (
          <span className="pane-sub">
            {totals.taken} ticked · {totals.points} of 24 quest points{totals.spirit ? ` · +${totals.spirit} Spirit` : ""}
          </span>
        )}
        <div className="pane-tools">
          <button type="button" className="btn btn-sm" onClick={() => setAll(true)}>
            Tick all
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setAll(false)} disabled={!ticked.length}>
            Clear
          </button>
        </div>
      </div>
      <div className="pane-body">
        {!campaign ? (
          <p className="tree-note">Loading the campaign…</p>
        ) : (
          <>
            <div className="campaign-acts">{list(current)}</div>
            {legacy.length > 0 && (
              <details className="campaign-legacy">
                <summary>Older content the wiki marks as legacy ({legacy.reduce((n, g) => n + g.bonuses.length, 0)})</summary>
                <div className="campaign-acts">{list(legacy)}</div>
              </details>
            )}
            <p className="campaign-source">
              From the{" "}
              <a href={campaign.source} target="_blank" rel="noreferrer">
                PoE2 wiki
              </a>{" "}
              as of {campaign.built}. The 1.0 campaign appears here once the wiki lists it.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
