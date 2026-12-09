# 012 — Use a stable key for ISS trajectory segments

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Bugs & correctness
- **Rule**: react-doctor/no-array-index-as-key
- **Estimated scope**: 1 file, 1 line

## Problem

`src/pages/ISSPage.tsx:196` renders the date-line-split trajectory and falls back to the array index when the first point is missing:

```tsx
{pathSegments.map((seg, idx) => (
  <Polyline
    key={seg[0] ? `${seg[0][0]}-${seg[0][1]}` : idx}
    ...
  />
))}
```

In practice `seg[0]` always exists: `pathSegments` seeds `currentSegment` with the current position (`src/pages/ISSPage.tsx:149`) and re-seeds immediately after every date-line split (`:156-159`). But the `idx` fallback is still an index key, so the detector fires and the identity is not well-defined if a segment were ever empty.

A segment is uniquely identified by its start point plus its length; the trajectory moves every refresh, so endpoint-plus-length is the right stable-ish identity for a given render.

Canonical guidance: use a per-item identifier; if none exists, derive one from content. Do not key by index.

## Target

```tsx
{pathSegments.map((seg) => (
  <Polyline
    key={`${seg[0]?.[0]},${seg[0]?.[1]}:${seg.length}`}
    positions={seg}
    ...
  />
))}
```

This removes the unused `idx` parameter and the index fallback. Optional chaining keeps it safe under `noUncheckedIndexedAccess` without reintroducing an index key.

## Repo conventions to follow

- `Polyline` is a leaf here; changing its key does not affect `positions`, `pathOptions`, or the `chartPalette().primary` color.
- Match the template-literal style already used for the key.

## Steps

1. Drop the `, idx` parameter from the `pathSegments.map` callback.
2. Replace the `key={...}` expression with the start-point-plus-length template above.
3. Re-read the diff; confirm `idx` is no longer referenced in that block.

## Boundaries

- Do not change `pathSegments` construction or the date-line split threshold (`> 180`).
- Do not add a memoized id field to the segment arrays.
- Keep the `seg[0] ?`-style safety only if type-checking requires it; prefer optional chaining.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `no-array-index-as-key` at `ISSPage.tsx:198`.
- **Behavior check**: open `/astronomy/iss`; the trajectory polyline renders across the map, and it still splits cleanly when the ground track crosses the date line.
- **Done when**: the diagnostic is gone and the trajectory renders unchanged.
