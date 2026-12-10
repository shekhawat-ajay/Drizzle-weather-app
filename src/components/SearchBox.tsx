import {
  use,
  useEffect,
  useRef,
  useState,
  useCallback,
  FormEvent,
  ChangeEvent,
} from "react";
import { LocationContext } from "@/context/LocationContext";
import useLocation from "@/hooks/useLocation";
import useComboboxKeyboard from "@/hooks/useComboboxKeyboard";
import { MapPin, MapPinOff } from "lucide-react";
import { cn } from "@/utils/cn";
import { ResultType } from "@/schema/location";

const DEBOUNCE_DELAY = 375;
const RECENTS_KEY = "drizzle-recents";
const MAX_RECENTS = 5;

function getRecents(): ResultType[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    if (raw) return JSON.parse(raw) as ResultType[];
  } catch { /* ignore */ }
  return [];
}
function pushRecent(loc: ResultType) {
  try {
    const recents = getRecents().filter((r) => r.id !== loc.id);
    recents.unshift(loc);
    localStorage.setItem(RECENTS_KEY, JSON.stringify(recents.slice(0, MAX_RECENTS)));
  } catch { /* ignore */ }
}

// Range check: valid coordinates, not just integers.
function isLocationValid(latitude: number, longitude: number): boolean {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

interface SuggestionVisibility {
  showDropdown: boolean;
  isLoading: boolean;
  hasError: boolean;
  hasData: boolean;
  debouncedQuery: string;
  inputQuery: string;
  resultsCount: number;
  recentsCount: number;
}

// Decide which passive panels belong under the search field.
function getSuggestionPanels({
  showDropdown,
  isLoading,
  hasError,
  hasData,
  debouncedQuery,
  inputQuery,
  resultsCount,
  recentsCount,
}: SuggestionVisibility): { showNoResults: boolean; showRecents: boolean } {
  const showNoResults =
    showDropdown &&
    !isLoading &&
    !hasError &&
    debouncedQuery.length >= 2 &&
    hasData &&
    resultsCount === 0;

  const showRecents =
    showDropdown &&
    inputQuery.trim().length < 2 &&
    !isLoading &&
    resultsCount === 0 &&
    recentsCount > 0;

  return { showNoResults, showRecents };
}

function SearchResultsPanel({
  results,
  activeIndex,
  onHover,
  onSelect,
}: {
  results: ResultType[];
  activeIndex: number;
  onHover: (index: number) => void;
  onSelect: (location: ResultType) => void;
}) {
  return (
    <div
      className={cn(
        "border-base-content/10 bg-base-300 absolute top-full z-[1001] mt-2 max-h-60 w-full max-w-lg overflow-hidden rounded-lg border shadow-xl",
        results.length >= 4 && "scrollbar-thin overflow-y-auto",
      )}
    >
      <ul id="search-results" role="listbox" className="divide-base-content/5 divide-y">
        {results.map((location, index) => (
          <li
            key={location.id}
            id={`search-result-${location.id}`}
            role="option"
            aria-selected={index === activeIndex}
            onClick={() => onSelect(location)}
            onMouseEnter={() => onHover(index)}
            className="hover:bg-base-200 aria-selected:bg-base-200 cursor-pointer transition-colors duration-150"
          >
            <div className="flex items-center gap-3 px-4 py-3">
              <MapPin className="text-base-content/60 size-4" />
              <div>
                <p className="text-base-content text-sm font-medium">
                  {location.name}
                </p>
                <p className="text-base-content/60 text-xs">
                  {location.admin1}, {location.country}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function SearchBox() {
  const [inputQuery, setInputQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [results, setResults] = useState<ResultType[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recents, setRecents] = useState<ResultType[]>(() => {
    try { return getRecents(); } catch { return []; }
  });
  const { setLocation } = use(LocationContext)!;
  const inputRef = useRef<HTMLDivElement>(null);
  const debounceTimeoutRef = useRef<number | null>(null);

  const { data, isLoading, error } = useLocation(debouncedQuery);

  // Enter selects first result if available, otherwise just triggers search dropdown
  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedQuery = inputQuery.trim();
    if (trimmedQuery.length < 2) {
      setResults([]);
      setDebouncedQuery("");
      setShowDropdown(false);
      return;
    }
    // If we already have results for this query, select first immediately
    if (trimmedQuery === debouncedQuery && results?.[0]) {
      handleSelectLocation(results[0]);
      return;
    }
    // Otherwise trigger search and let dropdown selection handle it — don't clear input yet
    if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    setDebouncedQuery(trimmedQuery);
    setShowDropdown(true);
  };

  // handle debouncing of input query
  useEffect(() => {
    const trimmedQuery = inputQuery.trim();
    if (trimmedQuery.length < 2) {
      setDebouncedQuery("");
      setResults([]);
      return;
    }

    debounceTimeoutRef.current = setTimeout(() => {
      setDebouncedQuery(trimmedQuery);
      setShowDropdown(true);
    }, DEBOUNCE_DELAY);

    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [inputQuery]);

  // handle selected location validation — range check, not integer check
  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.length < 2) {
      setResults([]);
      setActiveIndex(-1);
      return;
    }

    if (data?.results) {
      const validSearchResults = data.results.filter((result: ResultType) =>
        isLocationValid(result.latitude, result.longitude),
      );
      setResults(validSearchResults);
      setActiveIndex(-1);
    } else {
      setResults([]);
      setActiveIndex(-1);
    }
  }, [data, debouncedQuery]);

  // handle what user type in input form
  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setInputQuery(value);
  };

  //handle selected location by user
  const handleSelectLocation = useCallback(
    (selectedLocation: ResultType) => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
      pushRecent(selectedLocation);
      setRecents(getRecents());
      setLocation(selectedLocation);
      setInputQuery("");
      setDebouncedQuery("");
      setResults([]);
      setShowDropdown(false);
      setActiveIndex(-1);
    },
    [setLocation],
  );

  //Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        inputRef.current &&
        !inputRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Also close on blur (covers cases where wrapper stretches full width)
  const handleBlur = useCallback(() => {
    // Small delay so that click on a result item fires before we clear
    setTimeout(() => {
      if (
        inputRef.current &&
        !inputRef.current.contains(document.activeElement)
      ) {
        setShowDropdown(false);
      }
    }, 150);
  }, []);

  // Re-show dropdown when input is focused and there's a valid query
  const handleFocus = useCallback(() => {
    if (inputQuery.trim().length >= 2 || recents.length > 0) {
      setShowDropdown(true);
    }
  }, [inputQuery, recents.length]);

  const showResults = showDropdown && results.length > 0;
  const { showNoResults, showRecents } = getSuggestionPanels({
    showDropdown,
    isLoading,
    hasError: Boolean(error),
    hasData: Boolean(data),
    debouncedQuery,
    inputQuery,
    resultsCount: results.length,
    recentsCount: recents.length,
  });
  const popupOpen = showResults || showNoResults || showRecents;

  const handleInputKeyDown = useComboboxKeyboard({
    open: showResults,
    optionCount: results.length,
    activeIndex,
    setActiveIndex,
    onSelect: (index) => {
      const location = results[index];
      if (location) handleSelectLocation(location);
    },
    onClose: () => {
      setShowDropdown(false);
      setActiveIndex(-1);
    },
  });

  // Keep the active option in view while arrowing through a long list.
  useEffect(() => {
    if (!showResults || activeIndex < 0) return;
    const active = results[activeIndex];
    if (!active) return;
    document
      .getElementById(`search-result-${active.id}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, results, showResults]);

  return (
    <div
      className="relative flex flex-col items-center justify-center"
      ref={inputRef}
      onBlur={handleBlur}
    >
      <form onSubmit={handleSearch} className="flex w-full justify-center">
        <label className="input w-full max-w-lg">
          {isLoading ? (
            <span className="loading loading-spinner loading-sm text-base-content/60"></span>
          ) : (
            <svg
              className="text-base-content/60 h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
            >
              <g
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeWidth="2.5"
                fill="none"
                stroke="currentColor"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.3-4.3"></path>
              </g>
            </svg>
          )}

          <input
            type="search"
            value={inputQuery}
            placeholder="Search city..."
            onChange={handleInputChange}
            onFocus={handleFocus}
            onKeyDown={handleInputKeyDown}
            aria-label="Search city"
            aria-expanded={popupOpen}
            aria-controls={showResults ? "search-results" : undefined}
            aria-activedescendant={
              showResults && activeIndex >= 0
                ? `search-result-${results[activeIndex]?.id}`
                : undefined
            }
            aria-autocomplete="list"
            role="combobox"
            className="grow bg-transparent text-sm outline-none placeholder:text-base-content/70"
          />
        </label>
      </form>
      {showResults ? (
        <SearchResultsPanel
          results={results}
          activeIndex={activeIndex}
          onHover={setActiveIndex}
          onSelect={handleSelectLocation}
        />
      ) : null}
      {error ? (
        <div className="absolute top-full z-[1001] mt-2 text-center">
          <p className="text-error text-sm">Something went wrong!</p>
        </div>
      ) : null}
      {showNoResults ? (
        <div className="border-base-content/10 bg-base-300 absolute top-full z-[1001] mt-2 w-full max-w-lg rounded-lg border shadow-xl">
          <div className="flex items-center gap-3 p-4">
            <MapPinOff className="text-base-content/60 size-4 shrink-0" />
            <p className="text-base-content/60 text-sm">
              No cities found for &ldquo;{debouncedQuery}&rdquo;
            </p>
          </div>
        </div>
      ) : null}
      {showRecents ? (
        <div className="border-base-content/10 bg-base-300 absolute top-full z-[1001] mt-2 w-full max-w-lg rounded-lg border shadow-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <p className="text-base-content/60 text-xs font-medium uppercase tracking-wider">Recent</p>
            <button
              onClick={() => {
                try { localStorage.removeItem(RECENTS_KEY); } catch { /* ignore */ }
                setRecents([]);
              }}
              className="btn btn-ghost btn-sm min-h-11"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recents.map((r) => (
              <button
                key={r.id}
                onClick={() => handleSelectLocation(r)}
                className="badge badge-outline gap-1.5 min-h-11 px-3"
              >
                <MapPin className="size-3 opacity-60" />
                {r.name}{r.admin1 ? `, ${r.admin1}` : ""}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
