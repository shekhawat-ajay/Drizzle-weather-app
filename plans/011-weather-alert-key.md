# 011 — Use a stable key for weather alerts

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: LOW
- **Category**: Bugs & correctness
- **Rule**: react-doctor/no-array-index-as-key
- **Estimated scope**: 1 file, 1 line

## Problem

`src/components/weather/WeatherAlerts.tsx:670` keys each alert by tag plus array index:

```tsx
{alerts.map((alert, idx) => (
  <AlertCard
    key={`${alert.tag}-${idx}`}
    alert={alert}
    index={idx}
    single={isSingle}
  />
))}
```

`alert.tag` is not unique — `"sun"` covers sunrise, sunset, and stargazing, and `"storm"`/`"rain"` can each produce several variants. The index then disambiguates, so the key is index-dependent and changes identity when the alert order shifts as weather updates. `AlertCard` is currently stateless, so the blast radius is limited to losing DOM/animation continuity on reorder, but the key is still not a stable identity.

Every generated alert has a distinct human-readable `text` (e.g. `"Fog now · visibility 0.4 km"`), and `Alert` already carries it (`src/components/weather/WeatherAlerts.tsx:35`).

Canonical guidance: use a stable per-item identifier; if items lack one, derive one from content. `text` is the natural identity here.

## Target

```tsx
{alerts.map((alert, idx) => (
  <AlertCard
    key={alert.text}
    alert={alert}
    index={idx}
    single={isSingle}
  />
))}
```

`idx` stays as a prop because `AlertCard` uses it for stagger timing; only the `key` changes.

## Repo conventions to follow

- `AlertCard` already receives the full `alert` object, so no prop changes are needed.
- The alert list is sorted/deduped before render in `useWeatherAlerts` (`src/components/weather/WeatherAlerts.tsx:177`); `text` is the visible identity users see.

## Steps

1. Change `key={`${alert.tag}-${idx}`}` to `key={alert.text}` at line 672.
2. Keep the `index={idx}` prop untouched.
3. Re-read the diff.

## Boundaries

- Do not change alert generation, ordering, dedupe, or `AlertCard` rendering.
- Do not introduce a synthetic id field on `Alert` for this; `text` is already unique.
- If two alerts ever share identical `text`, that is a data bug to report, not to paper over with an index.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `no-array-index-as-key` at `WeatherAlerts.tsx:672`.
- **Behavior check**: open `/` with alerts present; change units and confirm the cards still update. With mock data that reorders alerts, cards keep their identity instead of swapping DOM.
- **Done when**: the diagnostic is gone and alerts render correctly.
