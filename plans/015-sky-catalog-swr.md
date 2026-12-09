# 015 — Load the sky catalog with SWR (optional)

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Performance / data fetching
- **Rule**: react-doctor/no-fetch-in-effect
- **Estimated scope**: 1 file, ~60 lines rewritten

## Problem

`src/features/skymap/useSkyCatalog.ts:54` loads five static JSON files (`stars.bright`, `dso`, `constellations`, `objects`, then `stars.full`) inside a `useEffect` with a `cancelled` flag. Correctness is fine — the cleanup prevents late `setState` — but:

- every `SkyMapPage` mount refetches all five files, even though they are immutable build assets and other tabs already visited them;
- the hook hand-rolls loading/error state that the app already standardizes through SWR (`src/main.tsx:10`, and every `/hooks` data hook);
- the detector’s canonical correction is to use a data-fetching library instead of an effect for client fetches.

This plan also delivers the only user-visible network win in the audit: revisiting the sky map becomes instant and the static JSON is served from SWR’s cache.

## Target

Keep the returned `SkyCatalog` shape exactly (`bright`, `full`, `dso`, `constellations`, `showers`, `loading`, `error`) so `SkyMapPage` and `SkyMapView` do not change.

```ts
import useSWR from "swr";
import { fetcher } from "@/utils/api/apiDataFetcher";

const BASE = import.meta.env.BASE_URL;
const CATALOG_KEY = [
  `${BASE}data/skymap/stars.bright.json`,
  `${BASE}data/skymap/dso.json`,
  `${BASE}data/skymap/constellations.json`,
  `${BASE}data/skymap/objects.json`,
] as const;

const STATIC_OPTIONS = {
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  dedupingInterval: 3600_000,
} as const;

export default function useSkyCatalog(): SkyCatalog {
  const { data, error } = useSWR(
    CATALOG_KEY,
    async ([brightUrl, dsoUrl, constellationsUrl, objectsUrl]) => {
      const [b, d, c, o] = await Promise.all([
        fetcher(brightUrl),
        fetcher(dsoUrl),
        fetcher(constellationsUrl),
        fetcher(objectsUrl),
      ]);
      return {
        bright: b as SkyStar[],
        dso: d as SkyDso[],
        constellations:
          (c as { constellations: SkyConstellation[] }).constellations ?? [],
        showers: showersFromRegistry(o as SkyObjectRegistry),
      };
    },
    STATIC_OPTIONS,
  );

  // Tiered load: the full star field streams in only after the bright tier resolves.
  const { data: full } = useSWR(
    data ? `${BASE}data/skymap/stars.full.json` : null,
    fetcher,
    STATIC_OPTIONS,
  );

  return {
    bright: data?.bright ?? [],
    full: (full as SkyStar[] | undefined) ?? null,
    dso: data?.dso ?? [],
    constellations: data?.constellations ?? [],
    showers: data?.showers ?? [],
    loading: !data && !error,
    error: error ? (error as Error).message : null,
  };
}
```

Notes:

- `fetcher` (`src/utils/api/apiDataFetcher.ts:28`) is axios-based and resolves relative URLs against the current origin, so the `BASE_URL`-prefixed paths work in dev and under a deployed sub-path.
- The conditional `full` key (`data ? url : null`) preserves the current “stream the full catalog after the first tier paints” behavior instead of firing all five at once.
- `dedupingInterval: 3600_000` matches the static-data pattern in `src/hooks/useElevation.ts:17`.

## Repo conventions to follow

- Follow `src/hooks/useElevation.ts` for the static-SWR options block.
- Keep `showersFromRegistry` and its sorting untouched.
- The hook file stops importing `useEffect`/`useState`; it keeps `useSWR`.
- Do not lift the catalog into a context or module-level cache; SWR is the cache.

## Steps

1. Replace the import line with `useSWR` + `fetcher`.
2. Add `BASE`, `CATALOG_KEY`, and `STATIC_OPTIONS` at module scope next to `showersFromRegistry`.
3. Replace the component body with the two `useSWR` calls above and the derived return.
4. Delete the now-unused `useEffect`/`useState` imports and the `cancelled` machinery.
5. Re-read the diff; the exported hook signature and return keys must be byte-identical.

## Boundaries

- Do not change JSON shapes, file names, or the bright→full tiering.
- Do not change `SkyCatalog` or its consumers.
- Do not add auth headers or global SWR config changes for static assets.
- If `BASE_URL` is ever an absolute URL, confirm axios accepts it; otherwise use raw `fetch` with the same shape.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `no-fetch-in-effect` for `useSkyCatalog.ts`.
- **Behavior check**: open `/astronomy/skymap` cold — bright stars appear first, full star field fills in; then navigate away and back and confirm the second visit renders immediately with no new network request in the Network panel (cache hit).
- **Error check**: block one catalog URL in DevTools; `error` is populated and `loading` is false, matching current behavior.
- **Done when**: the diagnostic is gone, tiering is intact, and revisits are cached.
