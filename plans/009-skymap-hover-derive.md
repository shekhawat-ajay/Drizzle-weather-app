# 009 — Derive sky-map hover from `now` instead of clearing it in an effect

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Bugs & correctness (render efficiency)
- **Rule**: react-doctor/no-adjust-state-on-prop-change, react-doctor/no-effect-chain
- **Estimated scope**: 1 file, ~10 lines

## Problem

`src/features/skymap/SkyMapView.tsx:814` clears hover state whenever the `now` prop changes:

```tsx
// A moving sky invalidates any tooltip that was open.
useEffect(() => {
  setHoverId(null);
}, [now]);
```

The overlay effect then depends on both `hoverId` and `now`:

```tsx
}, [hoverId, selectedId, size, azOffset, layers, now]);
```

So one time-travel tick runs: `now` changes → effect 815 writes state → re-render → overlay effect runs. That is exactly the “adjust state on prop change” + “effect chain” pair: an extra render and an extra overlay paint on every tick, and the invalidated tooltip is only cleared after a commit.

`hoverId` is already narrow state that can be derived: a hover is valid only for the `now` it was captured at. Storing the timestamp alongside the id lets render compute whether the hover still applies, so no effect is needed.

Canonical guidance: compute derived values during render and move the state write into the event that starts the interaction.

## Target

Replace the `hoverId` state with a timestamped record and derive the effective id:

```tsx
const [hover, setHover] = useState<{ id: string | null; at: Date }>({
  id: null,
  at: now,
});

// A hover captured at a different `now` refers to a sky that has moved.
const hoverId = hover.at === now ? hover.id : null;
```

Replace every `setHoverId(x)` with `setHover({ id: x, at: now })`. The sites are:

| Line | Context | New call |
| --- | --- | --- |
| 915 | Escape key | `setHover({ id: null, at: now })` |
| 922 | pointer down | `setHover({ id: null, at: now })` |
| 934 | pointer move hit-test | `setHover({ id: target?.id ?? null, at: now })` |
| 942 | tap identifies object | `setHover({ id: target?.id ?? null, at: now })` |
| 947 | pointer leave | `setHover({ id: null, at: now })` |

Delete the effect at lines 814-817. Keep the overlay effect dependency array `[hoverId, selectedId, size, azOffset, layers, now]`: the overlay still has to repaint when `now` moves the base layer, but it can read `hoverId` directly instead of being reset through state.

`now` is a `Date` prop that callers already recreate per tick, so identity comparison is the intended signal. `at: now` is a literal reference, not a copy; no cloning.

## Repo conventions to follow

- Keep `hoverId` as the derived local name so the overlay call at line 860 and the `if (!hoverId)` guard at line 671 stay untouched.
- The other state setters (`azOffset`, `size`, `selectedId`) are unchanged.
- Follow the existing “state holds the thing that happened, render derives the rest” shape already used by `dragRef` + `points` in this component.

## Steps

1. Replace the `useState<string | null>(null)` for `hoverId` at line 739 with the `hover` record.
2. Add the derived `const hoverId = hover.at === now ? hover.id : null;` beside it.
3. Update the five `setHoverId` call sites in the table.
4. Delete the `[now]` effect at lines 814-817.
5. Re-read the diff; confirm there are no remaining `setHoverId` calls and no `hover` record is read anywhere except to derive `hoverId`.

## Boundaries

- Do not change the overlay drawing logic or `drawOverlayLayer`.
- Do not remove `now` from the overlay effect deps — only the state-reset effect goes.
- Coordinate with plan 010: it adds `onPointerCancel`/`onLostPointerCapture` handlers that should use the same `setHover({ id: null, at: now })` form. If 010 lands first, use `setHoverId(null)` and adjust when 009 lands.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` clears `no-adjust-state-on-prop-change` and `no-effect-chain` for `SkyMapView.tsx`.
- **Behavior check**: on `/astronomy/skymap`, hover a star, then advance time with the time-travel control; the tooltip disappears immediately and no stale ring remains. Hover again after the tick and confirm it works.
- **Profiler check**: record a time-travel tick with React DevTools and confirm the overlay no longer receives a second, state-reset-driven commit.
- **Done when**: both diagnostics are gone and hover still clears on sky motion.
