// The site header (D44): the brand, the tool groups, the current character, Ask AI and Settings.
// It replaces the left rail and its numbered journey. On phones the groups move into a menu.
import { ChevronDown, Copy, Menu, Settings, Sparkles, UserRound, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { setChatOpen, useChat } from "../ai/chat.ts";
import { href, navigate, type RoutePath } from "../app/router.ts";
import { groupFor, shownGroups, toolFor } from "../app/tools.ts";
import { buildLine, useJourney } from "../state/journey.tsx";
import { listProfiles, type BuildProfile } from "../state/profiles.ts";

export function BrandMark() {
  // A step numeral's frame: one outlined square holding a filled one, the target and you.
  return (
    <svg className="brand-mark" viewBox="0 0 22 22" aria-hidden="true">
      <rect x="1.75" y="1.75" width="18.5" height="18.5" rx="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="5.5" y="9.5" width="11" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}

/** A button that opens a small panel, closed by Escape, a click outside or following a link in it. */
function Popover({
  label,
  className,
  buttonClass,
  current,
  children,
}: {
  label: ReactNode;
  className?: string;
  buttonClass?: string;
  current?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      ref.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className={`popover ${className ?? ""}`} ref={ref}>
      <button
        type="button"
        className={buttonClass}
        aria-expanded={open}
        aria-controls={id}
        data-current={current || undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        <ChevronDown aria-hidden="true" className="popover-chevron" />
      </button>
      {open && (
        <div
          className="popover-panel"
          id={id}
          onClick={(e) => {
            if (e.target instanceof Element && e.target.closest("a")) setOpen(false);
          }}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function ToolLinks({ current, groupId }: { current: RoutePath; groupId?: string }) {
  return (
    <>
      {shownGroups()
        .filter((g) => !groupId || g.id === groupId)
        .map((g) => (
          <ul key={g.id} className="toollinks" aria-label={groupId ? undefined : g.label}>
            {!groupId && (
              <li className="toollinks-group" aria-hidden="true">
                {g.label}
              </li>
            )}
            {g.tools.map(({ path, label, icon: Icon }) => (
              <li key={path}>
                <a href={href(path)} aria-current={toolFor(current)?.path === path ? "page" : undefined}>
                  <Icon aria-hidden="true" strokeWidth={1.75} />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        ))}
    </>
  );
}

function CharacterMenu() {
  const j = useJourney();
  const c = j.character;
  const [profiles, setProfiles] = useState<BuildProfile[] | null>(null);
  const [copied, setCopied] = useState(false);
  const code = c?.code;
  useEffect(() => {
    let live = true;
    listProfiles().then(
      (list) => live && setProfiles(list),
      () => live && setProfiles([]),
    );
    return () => {
      live = false;
    };
  }, [code]);

  if (!c) {
    return (
      <a className="charpill" href={href("start")}>
        <UserRound aria-hidden="true" strokeWidth={1.75} />
        <span className="charpill-name">{j.loading.character ? "Opening…" : "Open a build"}</span>
      </a>
    );
  }

  return (
    <Popover
      className="charmenu"
      buttonClass="charpill"
      label={
        <>
          <UserRound aria-hidden="true" strokeWidth={1.75} />
          <span className="charpill-text">
            <span className="charpill-name">{c.name}</span>
            <span className="charpill-line">
              {buildLine(c)}
              {c.example ? " · example" : ""}
            </span>
          </span>
          <span className="sr-only">: current character, switch or open another</span>
        </>
      }
    >
      {(close) => {
        const others = (profiles ?? []).slice(0, 6);
        return (
          <div className="charmenu-body">
            <p className="charmenu-title">
              <strong>{c.name}</strong>
              <span>{buildLine(c)}</span>
            </p>
            <a className="btn btn-small" href={href("character")}>
              Open character
            </a>
            {c.code && (
              <button
                type="button"
                className="btn btn-small btn-quiet"
                onClick={async () => {
                  await navigator.clipboard.writeText(c.code!);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1600);
                }}
              >
                <Copy aria-hidden="true" />
                {copied ? "Copied" : "Copy PoB code"}
              </button>
            )}
            {others.length > 0 && (
              <>
                <p className="charmenu-label">Switch to a saved build</p>
                <ul className="charmenu-list">
                  {others.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          close();
                          void j.openProfile(p).then(() => navigate("character"));
                        }}
                      >
                        {p.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="charmenu-foot">
              <a href={href("start", { new: "1" })}>Open another build</a>
              <a href={href("profiles")}>Saved builds</a>
            </div>
          </div>
        );
      }}
    </Popover>
  );
}

export function SiteHeader({ current }: { current: RoutePath }) {
  const chat = useChat();
  const [menu, setMenu] = useState(false);
  const activeGroup = groupFor(current)?.id;
  const feedback = href("feedback", current === "feedback" || current === "lab" ? undefined : { from: current });

  // Close the phone menu when the page changes.
  useEffect(() => setMenu(false), [current]);

  return (
    <header className="siteheader">
      <div className="siteheader-brand">
        <a className="brand" href={href("start")} aria-current={current === "start" ? "page" : undefined}>
          <BrandMark />
          POETool
        </a>
        {/* The guild test (D42): a small reminder that reports are wanted. */}
        <a className="test-badge" href={feedback} title="POETool is being tested by a few players. Tell us what's wrong or confusing.">
          Guild test
        </a>
      </div>

      <nav className="sitenav" aria-label="Tools">
        <a className="sitenav-link" href={href("start")} aria-current={current === "start" ? "page" : undefined}>
          Home
        </a>
        {shownGroups().map((g) =>
          g.tools.length === 1 ? (
            <a key={g.id} className="sitenav-link" href={href(g.tools[0]!.path)} aria-current={activeGroup === g.id ? "page" : undefined}>
              {g.tools[0]!.label}
            </a>
          ) : (
            <Popover key={g.id} label={g.label} buttonClass="sitenav-link" current={activeGroup === g.id}>
              {() => <ToolLinks current={current} groupId={g.id} />}
            </Popover>
          ),
        )}
      </nav>

      <div className="siteheader-tools">
        <CharacterMenu />
        <button
          type="button"
          className={chat.open ? "btn btn-small askai is-open" : "btn btn-small askai"}
          aria-expanded={chat.open}
          aria-controls="chat"
          onClick={() => setChatOpen(!chat.open)}
        >
          <Sparkles aria-hidden="true" />
          <span className="askai-label">Ask AI</span>
        </button>
        <a
          className="btn btn-small btn-icon settings-link"
          href={href("settings")}
          aria-label="Settings"
          aria-current={current === "settings" ? "page" : undefined}
        >
          <Settings aria-hidden="true" />
        </a>
        <button
          type="button"
          className="btn btn-small btn-icon menu-button"
          aria-expanded={menu}
          aria-controls="site-menu"
          aria-label={menu ? "Close menu" : "Menu"}
          onClick={() => setMenu((m) => !m)}
        >
          {menu ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>

      {menu && (
        <nav id="site-menu" className="site-menu" aria-label="Menu">
          <ul className="toollinks">
            <li>
              <a href={href("start")} aria-current={current === "start" ? "page" : undefined}>
                Home
              </a>
            </li>
          </ul>
          <ToolLinks current={current} />
          <ul className="toollinks">
            <li className="toollinks-group" aria-hidden="true">
              More
            </li>
            <li>
              <a href={href("profiles")}>Saved builds</a>
            </li>
            <li>
              <a href={href("settings")}>Settings</a>
            </li>
            <li>
              <a href={feedback}>Send feedback</a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
