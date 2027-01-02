import { useMemo, useRef, useState } from "react";
import type { ChangeEvent, KeyboardEvent } from "react";
import { Crosshair, Navigation, Search, X } from "lucide-react";
import {
  normalizeName,
  searchSky,
  type SearchEntry,
  type SearchIndex,
} from "./search";

interface SkySearchProps {
  index: SearchIndex;
  selectedId: string | null;
  bearingFor?: (entry: SearchEntry) => { alt: number; az: number } | null;
  onSelect: (entry: SearchEntry) => void;
}

const KIND_LABEL: Record<SearchEntry["kind"], string> = {
  star: "Star",
  dso: "Deep sky",
  constellation: "Constellation",
  planet: "Planet",
  dwarf_planet: "Dwarf planet",
  moon: "Moon",
  shower: "Shower",
  coordinates: "Coordinates",
};

export default function SkySearch({
  index,
  selectedId,
  bearingFor,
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
      <label className="input flex h-12 w-full items-center gap-2 sm:h-9">
        <Search className="text-base-content/60 h-4 w-4 shrink-0" />
        <input
          type="search"
          value={query}
          onChange={handleChange}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Find an object or enter RA/Dec (5h35m -5°)"
          aria-label="Search the sky catalog or enter RA and dec coordinates"
          aria-expanded={showDropdown}
          aria-controls="sky-search-results"
          aria-activedescendant={
            showDropdown && results[active]
              ? `sky-search-option-${results[active].entry.id}`
              : undefined
          }
          aria-autocomplete="list"
          role="combobox"
          className="h-11 min-w-0 grow bg-transparent text-base outline-none placeholder:text-base-content/60 sm:h-8 sm:text-sm"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setOpen(false);
            }}
            className="text-base-content/60 hover:text-base-content inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full sm:h-7 sm:w-7"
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
              No match for &ldquo;{query.trim()}&rdquo;. Try a name, catalog
              id, or coordinates like 5h35m -5°.
            </li>
          ) : (
            results.map((result, index) => {
              const { entry, matched } = result;
              const showMatched =
                normalizeName(matched) !== normalizeName(entry.primary);
              const selected = entry.id === selectedId;
              const bearing = bearingFor?.(entry) ?? null;
              const below = bearing ? bearing.alt <= 0 : false;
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
                  className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                    index === active || selected
                      ? "bg-base-200"
                      : "hover:bg-base-200/60"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="text-base-content block truncate text-sm font-medium">
                      {entry.kind === "coordinates" && (
                        <Crosshair
                          aria-hidden="true"
                          className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]"
                        />
                      )}
                      {entry.primary}
                    </span>
                    {showMatched && (
                      <span className="text-base-content/60 block truncate text-xs">
                        {matched}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {bearing && (
                      <span
                        title={`Azimuth ${Math.round(bearing.az)}°, altitude ${Math.round(bearing.alt)}°`}
                        className={`text-base-content/70 inline-flex items-center gap-1 font-mono text-xs ${
                          below ? "opacity-45" : ""
                        }`}
                      >
                        <Navigation
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                          style={{
                            // Lucide's Navigation tip points 45° clockwise
                            // from north; rotate so az=0 points up.
                            transform: `rotate(${bearing.az - 45}deg)`,
                          }}
                        />
                        {Math.round(bearing.alt)}°
                        <span className="sr-only">
                          bearing {Math.round(bearing.az)} degrees, altitude{" "}
                          {Math.round(bearing.alt)} degrees
                        </span>
                      </span>
                    )}
                    <span className="text-base-content/60 font-mono text-xs uppercase tracking-wider">
                      {KIND_LABEL[entry.kind]}
                    </span>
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
