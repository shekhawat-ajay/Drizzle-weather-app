# 002 — Make UnitsContext pure and stable

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: MEDIUM
- **Category**: Bugs & correctness (also Performance)
- **Rule**: react-doctor/no-impure-state-updater, react-doctor/no-side-effect-in-state-updater-function, react-doctor/jsx-no-constructed-context-values
- **Estimated scope**: 1 file, ~20 lines

## Problem

`src/context/UnitsContext.tsx:29` persists to `localStorage` inside the state updater:

```tsx
const setUnits: UnitsContextType["setUnits"] = (value) => {
  setUnitsState((prev) => {
    const next = typeof value === "function" ? value(prev) : value;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage unavailable
    }
    return next;
  });
};
```

React may replay updater functions (StrictMode, concurrent rendering), so the write can run more than once or observe inconsistent external state. Separately, the provider constructs a fresh value object on every render at line 42:

```tsx
<UnitsContext.Provider value={{ units, setUnits }}>
```

That re-renders every consumer (the weather cards, hourly/weekly forecasts, compare page, alerts) whenever `UnitsProvider` renders for any reason.

Canonical guidance:

- "Keep state updater callbacks pure and return only the next state. Move notifications, storage, timers, ref writes, and other external work into the event or effect that queues the update."
- "Wrap the value in `useMemo` (objects/arrays) or `useCallback` (functions) keyed on its real dependencies."

## Target

```tsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
// ...existing imports and getStoredUnits unchanged...

export function UnitsProvider({ children }: { children: React.ReactNode }) {
  const [units, setUnitsState] = useState<UnitSystem>(getStoredUnits);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, units);
    } catch {
      // storage unavailable
    }
  }, [units]);

  const setUnits = useCallback<UnitsContextType["setUnits"]>((value) => {
    setUnitsState((prev) => (typeof value === "function" ? value(prev) : value));
  }, []);

  const value = useMemo(() => ({ units, setUnits }), [units, setUnits]);

  return (
    <UnitsContext.Provider value={value}>
      {children}
    </UnitsContext.Provider>
  );
}
```

`useCallback` keeps `setUnits` stable so the `useMemo` value actually holds. The effect writes the current units on mount as well; that is harmless (it writes the same value that was just read) and matches the persistence pattern already used in `src/context/FavoritesContext.tsx:33`.

## Repo conventions to follow

- Follow `src/context/FavoritesContext.tsx:33-35` for the “persist state in a `useEffect`” pattern.
- Follow `src/context/FavoritesContext.tsx:44-58` for `useCallback` wrappers plus a stable context value.
- Keep the existing `getStoredUnits` reader and `STORAGE_KEY` unchanged.

## Steps

1. Add `useCallback`, `useEffect`, and `useMemo` to the React import at `src/context/UnitsContext.tsx:1`.
2. Replace the `setUnits` updater at lines 29-39 with the pure `useCallback` version above.
3. Add the `useEffect` that persists `units` to `localStorage`.
4. Replace the inline provider value at line 42 with the memoized `value`.
5. Re-read the diff; confirm no other behavior changed.

## Boundaries

- Do not change the storage key, the stored value shape, or the returned context type.
- Do not split temperature/wind/precipitation units; that is a separate product decision.
- Keep `setUnits` callable with either a value or an updater function.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` clears all three targeted diagnostics.
- **Behavior check**: in the header, toggle °C↔°F; weather cards update immediately, then reload the page and confirm the choice persisted (check `localStorage["drizzle-units"]`).
- **Profiler check**: with React DevTools “Highlight updates” on, change the theme/route without changing units and confirm the units consumers no longer flash.
- **Done when**: units persist, the toggle still works, and the three diagnostics are gone.
