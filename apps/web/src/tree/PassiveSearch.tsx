import { Search } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { findPassives, useTreeData } from "./treeData.ts";
import { KIND_LABEL } from "./TreeView.tsx";

const PAGE_SIZE = 8;

interface PassiveSearchProps {
  search: string;
  onSearch: (value: string) => void;
  allocated: number[] | null;
  selected: number | null;
  onSelect: (id: number | null) => void;
}

export function PassiveSearch({ search, onSearch, allocated, selected, onSelect }: PassiveSearchProps) {
  const data = useTreeData();
  const results = useMemo(() => (data ? findPassives(data.nodes, search) : []), [data, search]);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const input = useRef<HTMLInputElement>(null);
  const firstNewResult = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (limit > PAGE_SIZE) firstNewResult.current?.focus();
  }, [limit]);

  return (
    <div
      className="passive-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          input.current?.focus();
          setOpen(false);
        }
      }}
    >
      <div className="tree-search">
        <Search aria-hidden="true" />
        <input
          ref={input}
          aria-label="Search passives"
          placeholder="Search passives, like cold resistance"
          value={search}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            onSearch(event.target.value);
            setLimit(PAGE_SIZE);
            setOpen(true);
          }}
        />
        <small role="status">{data && search.trim().length >= 2 && `${results.length} found`}</small>
      </div>
      {open && results.length > 0 && (
        <div className="passive-search-results">
          <ul aria-label="Passive search results">
            {results.slice(0, limit).map((node, index) => {
              const expanded = selected === node.id;
              const state = allocated && (allocated.includes(node.id) ? "Allocated" : "Not allocated");
              return (
                <li key={node.id}>
                  <button
                    type="button"
                    ref={index === limit - PAGE_SIZE ? firstNewResult : undefined}
                    aria-expanded={expanded}
                    onClick={() => onSelect(expanded ? null : node.id)}
                  >
                    <strong>{node.n || "Passive"}</strong>
                    <span>
                      {KIND_LABEL[node.k]}
                      {state && ` · ${state}`}
                    </span>
                  </button>
                  {expanded &&
                    (node.s.length ? (
                      <ul className="passive-search-stats" aria-label={`Modifiers for ${node.n || "this passive"}`}>
                        {node.s.map((line, position) => (
                          <li key={position}>{line}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="passive-search-stats">No modifiers listed.</p>
                    ))}
                </li>
              );
            })}
          </ul>
          {results.length > limit && (
            <button type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>
              Show more passives
            </button>
          )}
        </div>
      )}
    </div>
  );
}
