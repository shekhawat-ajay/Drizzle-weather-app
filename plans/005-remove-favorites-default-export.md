# 005 — Remove the unused Favorites context default export

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Maintainability & architecture
- **Rule**: react-doctor/only-export-components
- **Estimated scope**: 1 file, 1 line

## Problem

`src/context/FavoritesContext.tsx:68` exports the context object as a non-component value:

```tsx
export default FavoritesContext;
```

The same file exports `FavoritesProvider` and `useFavoritesContext`, so the default export breaks the Fast Refresh boundary. No file imports the default; consumers use the named hook via `src/hooks/useFavorites.ts:1`.

Canonical guidance: split non-component exports out, or remove them when unused. Here the default is unused, so deleting it is the smallest fix and keeps the context module-local.

## Target

Delete the final line:

```tsx
export default FavoritesContext;
```

Keep `FavoritesContext` as a module-local `const` and keep the named `useFavoritesContext` export.

## Repo conventions to follow

- The context object is already local in `src/context/FavoritesContext.tsx:26`; only the default export line needs to go.
- `useFavorites` continues to import the named hook.

## Steps

1. Run `rg "default.*FavoritesContext|from \"@/context/FavoritesContext\"" src` and confirm no default import exists.
2. Delete `export default FavoritesContext;` at `src/context/FavoritesContext.tsx:68`.
3. Re-read the diff.

## Boundaries

- Do not move the context to a new file.
- Do not change the provider or hook API.
- If a default importer is found, stop and report it.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `only-export-components` for `FavoritesContext.tsx`.
- **Behavior check**: toggle a favorite and open the compare page; both still read the same context.
- **Done when**: the diagnostic is gone and favorites still work.
