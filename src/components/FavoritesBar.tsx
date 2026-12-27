import { useContext } from "react";
import { Link } from "react-router";
import { Star, X, GitCompare } from "lucide-react";
import { LocationContext } from "@/context/LocationContext";
import { useAppTheme } from "@/context/ThemeContext";
import useFavorites from "@/hooks/useFavorites";
import type { ResultType } from "@/schema/location";

export default function FavoritesBar() {
  const { setLocation } = useContext(LocationContext)!;
  const { theme } = useAppTheme();
  const { favs, remove } = useFavorites();

  const handleSelect = (loc: ResultType) => {
    setLocation(loc);
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  // One reserved, single-line strip keeps the page below it still when the
  // first favorite is added or the last one is removed. Items are left-aligned
  // so appending a chip or the Compare link never shifts existing favorites.
  return (
    <div
      aria-label="Favorites"
      className="mx-auto mb-3 flex h-11 max-w-lg items-center gap-2 overflow-x-auto text-left"
    >
      <span className="text-base-content/60 flex shrink-0 items-center gap-1 text-xs font-medium tracking-wider uppercase">
        <Star size={12} /> Favorites
      </span>
      {favs.length === 0 ? (
        <span className="text-base-content/60 shrink-0 text-xs">
          Star a city to pin it here
        </span>
      ) : (
        <>
          {favs.map((f) => (
            <span key={f.id} className="badge shrink-0 gap-0 py-0 pr-0 pl-3">
              <button
                onClick={() => handleSelect(f)}
                className="hover:text-primary text-base-content/70 min-h-11 px-1"
              >
                {f.name}
                {f.admin1 ? `, ${f.admin1}` : ""}
              </button>
              <button
                onClick={() => remove(f.id)}
                aria-label={`Remove ${f.name}`}
                className="hover:bg-base-300 text-base-content/60 hover:text-base-content/80 min-h-11 min-w-11 rounded-full p-1"
              >
                <X size={12} />
              </button>
            </span>
          ))}
          {favs.length >= 2 && theme === "weather" ? (
            <Link
              to={`/compare?ids=${favs.slice(0, 2).map((f) => f.id).join(",")}`}
              className="badge badge-primary min-h-11 shrink-0 gap-1 px-3"
            >
              <GitCompare size={12} /> Compare
            </Link>
          ) : null}
        </>
      )}
    </div>
  );
}
