# 004 — Memoize the Favorites context value

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: MEDIUM
- **Category**: Performance
- **Rule**: react-doctor/context-provider-value-from-unmemoized-local-literal
- **Estimated scope**: 1 file, ~5 lines

## Problem

`src/context/FavoritesContext.tsx:58` builds a new context value on every render:

```tsx
const value = { favs, isFav, toggle, remove, max: MAX_FAVS };
return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
```

Every consumer (favorites bar, compare page, weather cards that read favorites) re-renders whenever `FavoritesProvider` renders, even when `favs` did not change. `isFav`, `toggle`, and `remove` are already stable `useCallback` values (`src/context/FavoritesContext.tsx:44-56`), so the identity problem is only the object literal.

Canonical guidance: “Memoize the context value in component scope so consumers do not redraw every render.”

The canonical correction is:

```tsx
const value = useMemo(() => ({ theme }), [theme]);
```

## Target

```tsx
const value = useMemo(
  () => ({ favs, isFav, toggle, remove, max: MAX_FAVS }),
  [favs, isFav, toggle, remove],
);
```

Add `useMemo` to the React import at `src/context/FavoritesContext.tsx:1`:

```tsx
import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
```

`MAX_FAVS` is a module constant, so it does not need to be a dependency.

## Repo conventions to follow

- `src/context/UnitsContext.tsx` will use the same `useMemo` pattern after plan 002.
- Keep the existing `useCallback` wrappers; do not inline them into the value object.

## Steps

1. Add `useMemo` to the React import at line 1.
2. Replace the `const value = { ... }` line at line 58 with the memoized version above.
3. Leave the provider JSX and all callbacks unchanged.
4. Re-read the diff.

## Boundaries

- Do not change the `FavoritesContextType` shape or the exported hook.
- Do not remove the `max` field.
- Do not add new favorites behavior.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `context-provider-value-from-unmemoized-local-literal` for `FavoritesContext.tsx`.
- **Behavior check**: add and remove a favorite from the bar; the star state and compare page still update.
- **Profiler check**: with “Highlight updates” on, force an unrelated parent render and confirm favorites consumers no longer flash while `favs` is unchanged.
- **Done when**: the diagnostic is gone and favorites still toggle correctly.
