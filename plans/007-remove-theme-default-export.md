# 007 — Remove the unused Theme context default export

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Maintainability & architecture
- **Rule**: react-doctor/only-export-components
- **Estimated scope**: 1 file, 1 line

## Problem

`src/context/ThemeContext.tsx:27` exports the context object as a non-component value:

```tsx
export default ThemeContext;
```

The same file exports `ThemeProvider` and `useAppTheme`, so the default export breaks the Fast Refresh boundary. No file imports the default; consumers use the named `useAppTheme` hook (`src/components/Header.tsx:3`, `src/components/FavoritesBar.tsx:5`).

Canonical guidance: remove or split non-component exports. Because the default is unused, deleting it is the smallest fix.

## Target

Delete the final line:

```tsx
export default ThemeContext;
```

Keep `ThemeContext` module-local and keep the named `useAppTheme` export.

## Repo conventions to follow

- The context object is already local at `src/context/ThemeContext.tsx:6`; only the default export line needs to go.

## Steps

1. Run `rg "default.*ThemeContext|from \"@/context/ThemeContext\"" src` and confirm no default import exists.
2. Delete `export default ThemeContext;` at `src/context/ThemeContext.tsx:27`.
3. Re-read the diff.

## Boundaries

- Do not move the context to a new file.
- Do not change the provider or hook API.
- If a default importer is found, stop and report it.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `only-export-components` for `ThemeContext.tsx`.
- **Behavior check**: navigate Weather ↔ Astronomy; the header colors still switch.
- **Done when**: the diagnostic is gone and theming still works.
