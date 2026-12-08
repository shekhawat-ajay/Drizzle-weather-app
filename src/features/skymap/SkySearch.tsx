import { useMemo, useRef, useState } from "react";
import type { ChangeEvent, KeyboardEvent } from "react";
import { Search, X } from "lucide-react";
import {
  normalizeName,
  searchSky,
  type SearchEntry,
  type SearchIndex,
} from "./search";

interface SkySearchProps {
  index: SearchIndex;
  selectedId: string | null;
  onSelect: (entry: SearchEntry) => void;
}

const KIND_LABEL: Record<SearchEntry["kind"], string> = {
  star: "Star",
  dso: "Deep sky",
  constellation: "Constellation",
  planet: "Planet",
  moon: "Moon",
  shower: "Shower",
};

export default function SkySearch({
  index,
  selectedId,
  onSelect,
}: SkySearchProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const results = useMemo(
    () => (query.trim() ? searchSky(index, query, 8) : []),
    [index, query],
  );

  const commit = (entry: SearchEntry) => {
    setQuery(entry.primary);
    setOpen(false);
    setActive(0);
    onSelect(entry);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
    setOpen(true);
    setActive(0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((value) => Math.min(value + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => Math.max(value - 1, 0));
    } else if (event.key === "Enter") {
      const result = results[active];
      if (result) {
        event.preventDefault();
        commit(result.entry);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const showDropdown = open && query.trim().length > 0;

  return (
    <div
      ref={wrapperRef}
      className="relative mx-auto w-full max-w-md"
      onBlur={(event) => {
        if (!wrapperRef.current?.contains(event.relatedTarget as Node)) {
          setOpen(false);
        }
      }}
    >
      <label className="input input-sm flex w-full items-center gap-2">
        <Search className="text-base-content/60 h-4 w-4 shrink-0" />
        <input
          type="search"
          value={query}
          onChange={handleChange}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Find a star, planet, or object"
          aria-label="Search the sky catalog"
          aria-expanded={showDropdown}
          aria-controls="sky-search-results"
          aria-activedescendant={
            showDropdown && results[active]
              ? `sky-search-option-${results[active].entry.id}`
              : undefined
          }
          aria-autocomplete="list"
          role="combobox"
          className="grow bg-transparent text-sm outline-none placeholder:text-base-content/60"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setOpen(false);
            }}
            className="text-base-content/60 hover:text-base-content rounded-full p-0.5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </label>

      {showDropdown && (
        <ul
          id="sky-search-results"
          role="listbox"
          className="border-base-content/10 bg-base-300 absolute top-full z-[60] mt-1 max-h-72 w-full overflow-y-auto rounded-lg border shadow-xl"
        >
          {results.length === 0 ? (
            <li className="text-base-content/60 px-3 py-3 text-xs">
              No catalog object matches “{query.trim()}”.
            </li>
          ) : (
            results.map((result, index) => {
              const { entry, matched } = result;
              const showMatched =
                normalizeName(matched) !== normalizeName(entry.primary);
              const selected = entry.id === selectedId;
              return (
                <li
                  key={entry.id}
                  id={`sky-search-option-${entry.id}`}
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  // Keep focus in the search field so the option can be clicked
                  // without the blur handler closing the list first.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => commit(entry)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left transition-colors ${
                    index === active || selected
                      ? "bg-base-200"
                      : "hover:bg-base-200/60"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="text-base-content block truncate text-sm font-medium">
                      {entry.primary}
                    </span>
                    {showMatched && (
                      <span className="text-base-content/60 block truncate text-xs">
                        {matched}
                      </span>
                    )}
                  </span>
                  <span className="text-base-content/60 shrink-0 font-mono text-xs uppercase tracking-wider">
                    {KIND_LABEL[entry.kind]}
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
