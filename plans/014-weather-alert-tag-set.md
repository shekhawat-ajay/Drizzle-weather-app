# 014 — Use a Set for weather-alert tag checks (optional)

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Performance
- **Rule**: react-doctor/js-set-map-lookups
- **Estimated scope**: 1 file, ~1 helper + ~20 guard edits + every push site (~60 touches)

## Problem

`src/components/weather/WeatherAlerts.tsx:191` answers tag-membership by scanning the growing alert array:

```tsx
const hasTag = (...tags: AlertTag[]) => list.some(a => tags.includes(a.tag));
```

`hasTag` is called 20 times while building the list and the list only grows, so each call scans every alert pushed so far, and each scan does a linear `.includes` on the small tag argument. The canonical correction is to bucket the tags once and look them up with `.has`.

The honest caveat: the **outer** collection is tiny (a handful of alerts) and the **inner** `tags` rest-array is 1–2 elements, so the real-world gain is near zero. Worse, the straightforward rewrite that builds a `Set` from the rest args inside `hasTag` would allocate a Set 20 times per evaluation, which is *slower* than the current code. A correct Set fix must maintain the set incrementally as alerts are pushed.

## Target

Maintain a `presentTags` set alongside `list`, and push through one helper so the set can never drift:

```tsx
const list: Alert[] = [];
const presentTags = new Set<AlertTag>();
const pushAlert = (alert: Alert) => {
  list.push(alert);
  presentTags.add(alert.tag);
};
const pushDelight = (alert: Alert) => {
  delight.push(alert);
  presentTags.add(alert.tag);
};
const hasTag = (...tags: AlertTag[]) => tags.some((tag) => presentTags.has(tag));
```

Then replace every `list.push(x)` with `pushAlert(x)`, every `delight.push(x)` with `pushDelight(x)`, and every `hasTag("a", "b")` stays as-is (its body now uses `.has`).

Verify the ordering semantics: `presentTags` must be refreshed at exactly the same moments the old `list`/`delight` arrays grew. If the code clears or reassigns `list` mid-function (check before editing), the set must be rebuilt too.

## Repo conventions to follow

- Keep `Alert`, `AlertTag`, and the push object literals unchanged.
- Keep `delight` separate from `list` — they are merged later; the shared tag set must include both, matching the current `hasTag`, which only scans `list`. **If `hasTag` intentionally ignores `delight`, add only `list` pushes to the set and leave `delight` out.** Confirm this from the surrounding logic before editing.
- No new exports or types.

## Steps

1. Read the full `useWeatherAlerts` body and confirm whether `hasTag` should see `delight` tags. Default: mirror current behavior exactly (`list` only).
2. Add `presentTags` and the push helper(s) next to `const list: Alert[] = []`.
3. Replace pushes and keep every guard expression identical.
4. Re-read: `hasTag` must contain no `.includes` and every push to the tracked array must go through the helper.

## Boundaries

- Do not reorder alerts, change priorities, or alter dedupe behavior.
- Do not convert `delight` to an array of a different shape or merge it into `list`.
- If the file has any `list.splice`, `list.length = 0`, or reassignment, stop and report; the incremental set would be incorrect.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `js-set-map-lookups` at `WeatherAlerts.tsx:191`.
- **Behavior check**: compare the rendered alerts for the same mock weather before and after; they must be identical (text, kind, order, count).
- **Recommendation**: defer this plan unless a zero-finding score is required. The churn (~60 sites) is high and the measured benefit is negligible at this list size.
