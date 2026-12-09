# 010 — Clean up sky-map drags on pointer cancel / lost capture

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: MEDIUM
- **Category**: Bugs & correctness
- **Rule**: react-doctor/pointer-capture-needs-cancel-handler
- **Estimated scope**: 1 file, ~12 lines

## Problem

`src/features/skymap/SkyMapView.tsx:919` captures the pointer on pointer-down:

```tsx
onPointerDown={(e) => {
  e.currentTarget.setPointerCapture(e.pointerId);
  dragRef.current = { x: e.clientX, az: azOffset, moved: false };
  setHoverId(null);
}}
```

but only pointer-up clears `dragRef`:

```tsx
onPointerUp={(e) => {
  const drag = dragRef.current;
  dragRef.current = null;
  ...
}}
```

If the interaction is interrupted — a touch cancelled by the OS, the browser losing capture, a context menu, a tab switch mid-drag — no `pointerup` fires. `dragRef.current` stays set, so the next `pointermove` keeps rotating the sky as if the finger were still down, and `pointerleave` at line 946 refuses to clear hover because `dragRef.current` is truthy.

Canonical guidance: handle `onPointerCancel` (and/or `onLostPointerCapture`) with the same cleanup used for pointer-up so interrupted drags cannot stay active.

## Target

Add a shared cleanup and wire both interruption events. Because a cancel is not a tap, it must not run the “identify object” branch:

```tsx
// Interrupted gestures (OS cancel, lost capture) must not leave a drag active.
const endDrag = () => {
  if (!dragRef.current) return;
  dragRef.current = null;
  setHover({ id: null, at: now });
};
```

Then add to the container div, next to `onPointerUp`:

```tsx
onPointerCancel={endDrag}
onLostPointerCapture={endDrag}
```

The early return matters: `onLostPointerCapture` fires after a normal `pointerup`, and `onPointerUp` already nulls `dragRef` *and* sets the tap hover. Without the guard, `endDrag` would immediately clear the tooltip the tap just produced. Because `onPointerUp` nulls the ref first, lost-capture becomes a no-op; on a real cancel the ref is still set, so cleanup runs. If plan 009 has not landed yet, use `setHoverId(null)` instead of `setHover({ id: null, at: now })`.

Keep `onPointerUp` as-is: it must read `dragRef.current` *before* nulling it and must still treat a no-move release as a tap. Do not route pointer-up through `endDrag`.

## Repo conventions to follow

- Keep handlers inline like the existing `onPointerDown`/`onPointerMove`/`onPointerUp`/`onPointerLeave` props; a small `endDrag` const above the JSX is fine and matches `pickTarget` at line 866.
- `onLostPointerCapture` fires after a normal `pointerup` too; the `if (!dragRef.current) return;` guard makes it a no-op there, so it cannot clear the tap hover that `onPointerUp` just set.

## Steps

1. Define `endDrag` in component scope (after `pickTarget` is fine).
2. Add `onPointerCancel={endDrag}` and `onLostPointerCapture={endDrag}` to the focusable canvas wrapper div.
3. If plan 009 is applied, use the timestamped `setHover` form; otherwise `setHoverId(null)`.
4. Re-read the diff; confirm `onPointerUp` still reads `drag` before clearing and that a no-move release still calls `onSelect`.

## Boundaries

- Do not change the drag math (`drag.az - dx * 0.4`) or the keyboard rotation.
- Do not call `onSelect` from cancel/lost-capture.
- Do not release pointer capture manually unless needed; the browser does it on cancel/up.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `pointer-capture-needs-cancel-handler` for `SkyMapView.tsx`.
- **Behavior check**: start a drag on `/astronomy/skymap`, then trigger a cancel path (e.g. switch tabs or press Escape during the drag). On return, moving the pointer without a button must only hover, not rotate. Tapping still selects an object.
- **Done when**: the diagnostic is gone, drag no longer sticks after an interrupted gesture, and tap-to-select still works.
