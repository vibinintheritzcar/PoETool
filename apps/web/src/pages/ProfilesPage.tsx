import { useEffect, useState, type FormEvent } from "react";
import { POE_NINJA_URL } from "../app/links.ts";
import { href, navigate } from "../app/router.ts";
import { ImportBox } from "../components/ImportBox.tsx";
import { buildLine, ImportError, useJourney } from "../state/journey.tsx";
import { deleteProfile, importProfiles, listProfiles, saveProfile, type BuildProfile } from "../state/profiles.ts";

export function ProfilesPage({ refresh = false }: { refresh?: boolean }) {
  const j = useJourney();
  const [profiles, setProfiles] = useState<BuildProfile[] | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const characterCode = j.character?.code;
  const targetCode = j.target?.code ?? null;
  const busy = pending || j.loading.character || j.loading.target;
  const snapshot = {
    progress: { done: j.done, goal: j.goal },
    description: j.character ? [buildLine(j.character), j.character.mainSkill].filter(Boolean).join(" · ") : undefined,
    updated: new Date().toISOString(),
  };

  useEffect(() => {
    let live = true;
    listProfiles().then(
      (saved) => {
        if (live) setProfiles(saved);
      },
      () => {
        if (live) setError("This browser couldn't open your saved profiles.");
      },
    );
    return () => {
      live = false;
    };
  }, []);

  async function run(action: () => Promise<void>, failure: string) {
    setPending(true);
    setError(null);
    setNotice("");
    try {
      await action();
    } catch (err) {
      setNotice("");
      setError(err instanceof ImportError ? err.message : failure);
    } finally {
      setPending(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const profileName = name.trim();
    if (!characterCode || !profileName || busy) return;
    void run(async () => {
      await saveProfile({ id: crypto.randomUUID(), name: profileName, characterCode, targetCode, ...snapshot });
      setProfiles(await listProfiles());
      setName("");
      setNotice(`Saved ${profileName}.`);
    }, "Couldn't save the profile on this browser.");
  }

  function open(profile: BuildProfile) {
    void run(async () => {
      setNotice(`Opening ${profile.name}…`);
      await j.openProfile(profile);
      navigate("character");
    }, "Couldn't open this profile.");
  }

  function update(profile: BuildProfile) {
    if (!characterCode || busy) return;
    void run(async () => {
      await saveProfile({ ...profile, characterCode, targetCode, ...snapshot });
      setProfiles(await listProfiles());
      setNotice(`Updated ${profile.name}.`);
    }, "Couldn't update the profile.");
  }

  function remove(profile: BuildProfile) {
    if (!window.confirm(`Delete the saved profile “${profile.name}”?`)) return;
    void run(async () => {
      await deleteProfile(profile.id);
      setProfiles(await listProfiles());
      setNotice(`Deleted ${profile.name}.`);
    }, "Couldn't delete the profile.");
  }

  function download() {
    const records = (profiles ?? []).map(({ name, characterCode, targetCode, progress, description }) => ({
      name,
      characterCode,
      targetCode,
      progress,
      description,
    }));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, profiles: records })], { type: "application/json" }));
    link.download = "poetool-profiles.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return (
    <div className="page page-narrow">
      <div className="pagehead">
        <h1>Build profiles</h1>
        <p className="lede">Save a character and its target build together. Profiles are stored in this browser.</p>
      </div>
      <details className="plan-disclosure">
        <summary>Back up saved profiles</summary>
        <div className="openbox-actions">
          <button className="btn" disabled={!profiles?.length || busy} onClick={download}>
            Download backup
          </button>
          <label>
            Restore backup{" "}
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file)
                  void run(async () => {
                    const count = await importProfiles(file);
                    setProfiles(await listProfiles());
                    setNotice(`Restored ${count} ${count === 1 ? "profile" : "profiles"}.`);
                  }, "Couldn't restore that POETool profiles backup.");
              }}
            />
          </label>
        </div>
      </details>
      <div className="profiles-grid">
        <div className="profiles-stack">
          <section className="plate profiles-stack" aria-labelledby="paste-build-title">
            <h2 className="section-title" id="paste-build-title">
              {refresh ? "Refresh your character" : "Paste a new build"}
            </h2>
            <ImportBox
              role="character"
              refresh={refresh}
              label="Path of Building code"
              hint={
                refresh
                  ? "Copy a fresh code from poe.ninja or Path of Building, then paste it here."
                  : "Paste a code to open a different character."
              }
              submitLabel="Open character"
              onDone={() => navigate("character")}
            />
            <div className="openbox-actions">
              <a href={POE_NINJA_URL} target="_blank" rel="noreferrer">
                Open poe.ninja
              </a>
              <a href={href("start", { guide: "1" })}>How do I get a code?</a>
            </div>
          </section>
          <section className="plate profiles-stack" aria-labelledby="save-build-title">
            <h2 className="section-title" id="save-build-title">
              Save current builds
            </h2>
            {j.character && characterCode ? (
              <>
                <p>
                  {j.character.name}, {buildLine(j.character)}
                  {targetCode && j.target ? ` · Target: ${j.target.name}` : ""}
                </p>
                <form className="openbox" onSubmit={save}>
                  <label htmlFor="profile-name">Profile name</label>
                  <input
                    className="field"
                    id="profile-name"
                    value={name}
                    maxLength={80}
                    onChange={(event) => setName(event.target.value)}
                  />
                  <div className="openbox-actions">
                    <button className="btn btn-primary" type="submit" disabled={busy || !name.trim() || profiles === null}>
                      Save profile
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <p>Open a character from a Path of Building code to save a profile.</p>
            )}
          </section>
        </div>
        <section className="plate profiles-stack" aria-labelledby="saved-profiles-title">
          <h2 className="section-title" id="saved-profiles-title">
            Saved profiles
          </h2>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {profiles === null && !error && <p role="status">Loading profiles…</p>}
          {profiles?.length === 0 && <p>Your saved profiles will appear here.</p>}
          {!!profiles?.length && (
            <ul className="profile-list">
              {profiles.map((profile) => {
                const current =
                  profile.characterCode === characterCode && profile.targetCode === targetCode && (!j.target || targetCode !== null);
                const sameProgress = profile.progress?.goal === j.goal && JSON.stringify(profile.progress.done) === JSON.stringify(j.done);
                return (
                  <li className="profile-row" key={profile.id}>
                    <div>
                      <strong>{profile.name}</strong>
                      <p>{current ? "Current builds" : profile.targetCode ? "Character and target" : "Character only"}</p>
                      {profile.description && <p>{profile.description}</p>}
                      {profile.updated && <p>Updated {new Date(profile.updated).toLocaleDateString()}</p>}
                    </div>
                    <div className="openbox-actions">
                      <button
                        className="btn btn-small"
                        type="button"
                        disabled={busy || current}
                        aria-label={`Open ${profile.name}`}
                        onClick={() => open(profile)}
                      >
                        Open
                      </button>
                      <button
                        className="btn btn-small"
                        type="button"
                        disabled={busy || (current && sameProgress) || !characterCode}
                        aria-label={`Update ${profile.name} from current builds`}
                        onClick={() => update(profile)}
                      >
                        Update from current
                      </button>
                      <button
                        className="btn btn-quiet btn-small"
                        type="button"
                        disabled={busy}
                        aria-label={`Delete ${profile.name}`}
                        onClick={() => remove(profile)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
