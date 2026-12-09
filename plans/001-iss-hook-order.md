# 001 — Hoist the ISS outlet-context hook above `try/catch`

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: HIGH
- **Category**: Bugs & correctness
- **Rule**: react-doctor/rules-of-hooks
- **Estimated scope**: 1 file, ~8 lines

## Problem

`src/pages/ISSPage.tsx:133` calls `useOutletContext` inside a `try` block:

```tsx
export default function ISSPage() {
  const { data, error, isLoading } = useISS();
  const { points } = useISSTrajectory();
  const [activeTile, setActiveTile] = useState<TileKey>("Street");
  const [showPicker, setShowPicker] = useState(false);
  let passLat = 28.6, passLon = 77.2, passTz: string | undefined, passElev = 0;
  try {
    const ctx = useOutletContext<AstronomyOutletContext>();
    passLat = ctx.location.latitude;
    passLon = ctx.location.longitude;
    passTz = ctx.tz;
    passElev = ctx.elevationM ?? 0;
  } catch { /* standalone */ }
```

A hook may only run at the top level. Because this call sits in `try`, React can observe a different hook order if the block throws. `ISSPage` is routed as a child of `AstronomyPage` (`src/App.tsx:26`), and that parent always supplies the outlet context (`src/pages/AstronomyPage.tsx:99`), so the exception path is not needed for normal routing.

Canonical guidance: "Conditional/early-return: hoist the hook above all branches and move the condition inside it."

## Target

Hoist the hook to the top level and read the context directly, matching `MoonPage` and `SunPage`:

```tsx
const ctx = useOutletContext<AstronomyOutletContext>();
const passLat = ctx.location.latitude;
const passLon = ctx.location.longitude;
const passTz = ctx.tz;
const passElev = ctx.elevationM;
```

Why the `28.6 / 77.2 / 0` fallback was dropped: `ISSPage` has exactly one mount, `/astronomy/iss` (`src/App.tsx:233`), and its parent `AstronomyPage` always renders `<Outlet context={contextValue} />` (`src/pages/AstronomyPage.tsx:99`). There is no standalone render, and `MoonPage`/`SunPage` already dereference the same context without a guard.

A first implementation kept `ctx?.… ?? fallback`. That raised `ISSPage` from cyclomatic complexity 12 to 16 and tripped `no-high-complexity-react-function` (threshold 15). Removing the unreachable fallback restores 12 and leaves the rule clean without suppressing anything.

## Repo conventions to follow

- `src/pages/SunPage.tsx:13` calls `useOutletContext<AstronomyOutletContext>()` at the top level and dereferences the result directly. Imitate that placement and shape.
- Preserve the local names `passLat`, `passLon`, `passTz`, `passElev`; they are passed to `ISSPassPrediction` at `src/pages/ISSPage.tsx:260`.

## Steps

1. At `src/pages/ISSPage.tsx:138`, delete the `let` line and the `try { ... } catch { /* standalone */ }` block, and add the four direct `const` reads above.
2. Confirm `passLat`, `passLon`, `passTz`, and `passElev` are not reassigned later in the file.
3. Re-read the diff and remove only the now-unused comment.

## Boundaries

- Do not change `ISSPassPrediction` or its props.
- Do not add a fallback route or move `ISSPage` out of the outlet.
- Do not reintroduce the standalone coordinate fallback: it is unreachable and costs enough branches to trip the complexity rule.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `rules-of-hooks` at `src/pages/ISSPage.tsx`, and does not introduce `no-high-complexity-react-function`.
- **Behavior check**: open `/astronomy/iss`; the pass-prediction card and map still use the current location (Doodwa coordinates), and the console shows no hook-order warning.
- **Done when**: the diagnostic is gone, the ISS page renders, and no other React Doctor rule count rises.
