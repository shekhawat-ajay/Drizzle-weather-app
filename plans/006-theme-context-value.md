# 006 — Memoize the Theme context value

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: MEDIUM
- **Category**: Performance
- **Rule**: react-doctor/jsx-no-constructed-context-values
- **Estimated scope**: 1 file, ~4 lines

## Problem

`src/context/ThemeContext.tsx:16` constructs the provider value inline:

```tsx
return (
  <ThemeContext.Provider value={{ theme }}>
    <div data-app-theme={theme}>{children}</div>
  </ThemeContext.Provider>
);
```

`ThemeProvider` re-renders on every route change because it reads `useLocation()` at line 9. Each render creates a new `{ theme }` object, so every consumer re-renders even when the theme is unchanged. The theme value itself is already memoized at lines 11-14; only the object identity is unstable.

Canonical guidance: “Wrap the value in `useMemo` (objects/arrays) or `useCallback` (functions) keyed on its real dependencies.”

## Target

```tsx
const value = useMemo(() => ({ theme }), [theme]);

return (
  <ThemeContext.Provider value={value}>
    <div data-app-theme={theme}>{children}</div>
  </ThemeContext.Provider>
);
```

`useMemo` is already imported at `src/context/ThemeContext.tsx:1`.

## Repo conventions to follow

- Match the memoized-value shape used by `src/context/FavoritesContext.tsx` after plan 004.
- Keep the `data-app-theme` wrapper and its position around `children`.

## Steps

1. At `src/context/ThemeContext.tsx:16`, add `const value = useMemo(() => ({ theme }), [theme]);` immediately before the `return`.
2. Replace `value={{ theme }}` with `value={value}`.
3. Re-read the diff.

## Boundaries

- Do not change the theme derivation (`/astronomy` → “astronomy”, otherwise “weather”).
- Do not change the `data-app-theme` attribute or the hook API.
- Do not add theme persistence; that is out of scope.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `jsx-no-constructed-context-values` for `ThemeContext.tsx`.
- **Behavior check**: navigate between Weather and Astronomy; the header and favorites bar still switch theme correctly.
- **Profiler check**: with “Highlight updates” on, change a non-theme route and confirm theme consumers no longer flash.
- **Done when**: the diagnostic is gone and both themes render correctly.
