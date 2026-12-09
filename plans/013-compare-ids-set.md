# 013 — Use a Set for compare-page favorite ids

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Performance
- **Rule**: react-doctor/js-set-map-lookups
- **Estimated scope**: 1 file, 2 lines

## Problem

`src/pages/ComparePage.tsx:108` parses the `ids` query param into an array and then calls `.includes` inside a `filter`:

```tsx
const ids = idsParam.split(",").map(Number);
const matched = favs.filter((f) => ids.includes(f.id)).slice(0, 2);
```

This is O(ids × favs) and allocates a scan per favorite. Favorites are capped small (`MAX_FAVS`), so the absolute cost is tiny, but the rule is right about the shape: membership should be a `Set` lookup.

Canonical guidance: convert the looked-up collection to a `Set`/`Map` once and use `.has` in the predicate.

## Target

```tsx
const ids = new Set(idsParam.split(",").map(Number));
const matched = favs.filter((f) => ids.has(f.id)).slice(0, 2);
```

No other use of `ids` exists in the file, so the type change from `number[]` to `Set<number>` is local.

## Repo conventions to follow

- Keep the surrounding `if (idsParam)` guard and the `matched.length === 2` check.
- Keep `.slice(0, 2)` — comparing more than two locations is out of scope.

## Steps

1. Change `const ids = idsParam.split(",").map(Number);` to wrap the result in `new Set(...)`.
2. Change `ids.includes(f.id)` to `ids.has(f.id)`.
3. Re-read the diff.

## Boundaries

- Do not change the query-param format, the parse, or the two-location limit.
- Do not add validation for malformed ids; that is a separate concern.
- Do not change how `selected` defaults to `favs.slice(0, 2)`.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `js-set-map-lookups` at `ComparePage.tsx:109`.
- **Behavior check**: open `/compare?ids=<id1>,<id2>` with two favorites; the requested pair is selected. Open with one unknown id and confirm it falls back to the first two favorites.
- **Done when**: the diagnostic is gone and the selected pair is unchanged for the same query.
