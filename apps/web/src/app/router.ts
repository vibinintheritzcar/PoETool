// Minimal hash router: #/plan?step=ring
import { useEffect, useState } from "react";

export type RoutePath =
  | "start"
  | "character"
  | "profiles"
  | "target"
  | "plan"
  | "tree"
  | "gear"
  | "skills"
  | "items"
  | "craft"
  | "maps"
  | "ai"
  | "feedback"
  | "settings"
  | "lab";

const PATHS: RoutePath[] = [
  "start",
  "character",
  "profiles",
  "target",
  "plan",
  "tree",
  "gear",
  "skills",
  "items",
  "craft",
  "maps",
  "ai",
  "feedback",
  "settings",
  "lab",
];

export interface Route {
  path: RoutePath | null;
  query: URLSearchParams;
}

function parse(): Route {
  const hash = window.location.hash.replace(/^#\/?/, "");
  const [p = "", q = ""] = hash.split("?");
  const path = (PATHS as string[]).includes(p) ? (p as RoutePath) : null;
  return { path, query: new URLSearchParams(q) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const onChange = () => setRoute(parse());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export const href = (path: RoutePath, query?: Record<string, string>) =>
  `#/${path}${query ? `?${new URLSearchParams(query).toString()}` : ""}`;

export function navigate(path: RoutePath, query?: Record<string, string>) {
  window.location.hash = href(path, query);
}
