# 003 — Remove the unused Units context default export

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Maintainability & architecture
- **Rule**: react-doctor/only-export-components
- **Estimated scope**: 1 file, 1 line

## Problem

`src/context/UnitsContext.tsx:52` exports the context object as a non-component value:

```tsx
export default UnitsContext;
```

The file also exports the `UnitsProvider` component and the `useUnits` hook, so the default context export breaks the Fast Refresh boundary. A repository-wide search found no importer of the default export; every consumer imports the named `useUnits` hook (e.g. `src/components/weather/TodayWeather.tsx:8`).

Canonical guidance: "Split the module so the component file exports only components (and constants/hooks if your toolchain allows them)." Because the default export is unused, deleting it is the smallest behavior-preserving fix; the context stays module-local.

## Target

Delete the final line:

```tsx
export default UnitsContext;
```

Keep `UnitsContext` as a module-local `const` and keep the named `useUnits` export.

## Repo conventions to follow

- `src/context/FavoritesContext.tsx` exports `FavoritesProvider` and `useFavoritesContext` as named exports; the context object is local. Match that shape.
- Imitate `src/context/ThemeContext.tsx:23-25` for the named hook export.

## Steps

1. Run `rg "default.*UnitsContext|from \"@/context/UnitsContext\"" src` and confirm no default import exists.
2. Delete `export default UnitsContext;` at `src/context/UnitsContext.tsx:52`.
3. Re-read the diff.

## Boundaries

- Do not move the context to a new file; that adds churn for an unused export.
- Do not change `useUnits` or the provider’s public API.
- If an importer of the default export is found, stop and report it instead of deleting.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `only-export-components` for `UnitsContext.tsx`.
- **Behavior check**: toggle units in the header; consumers still update, and Vite Fast Refresh still preserves state while editing the file.
- **Done when**: the diagnostic is gone and the units toggle works.
