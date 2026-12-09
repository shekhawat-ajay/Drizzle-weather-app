# Improve React — plan index

- **Baseline**: 26 React Doctor findings at commit `464450c`
- **Evidence**: `npx react-doctor@latest --verbose` (JSON report written to a temp path, not this repo)
- **Scope**: every plan is behavior-preserving unless a step says otherwise
- **Execution rule**: fix one phase at a time. After each phase run:
  1. `npx tsc -b`
  2. `npm run lint`
  3. `npm test`
  4. `npx react-doctor@latest --verbose`
  5. confirm the targeted diagnostics are gone and the total count did not rise

## Status

| Plan | Title | Phase | Severity | Findings cleared | Status |
| --- | --- | --- | --- | --- | --- |
| 001 | Hoist the ISS outlet-context hook | 1 | HIGH | `rules-of-hooks` | DONE |
| 002 | Make UnitsContext pure and stable | 1 | MEDIUM | `no-impure-state-updater`, `no-side-effect-in-state-updater-function`, `jsx-no-constructed-context-values` | DONE |
| 003 | Remove the unused Units context default export | 1 | LOW | `only-export-components` | DONE |
| 004 | Memoize the Favorites context value | 2 | MEDIUM | `context-provider-value-from-unmemoized-local-literal` | DONE |
| 005 | Remove the unused Favorites context default export | 2 | LOW | `only-export-components` | DONE |
| 006 | Memoize the Theme context value | 2 | MEDIUM | `jsx-no-constructed-context-values` | DONE |
| 007 | Remove the unused Theme context default export | 2 | LOW | `only-export-components` | DONE |
| 008 | Migrate `.passthrough()` schemas to `z.looseObject` | 3 | MEDIUM | `zod-v4-no-deprecated-schema-apis` ×9 | DONE |
| 009 | Derive sky-map hover from `now` | 4 | LOW | `no-adjust-state-on-prop-change`, `no-effect-chain` | DONE |
| 010 | Add sky-map pointer-cancel cleanup | 4 | MEDIUM | `pointer-capture-needs-cancel-handler` | DONE |
| 011 | Use a stable key for weather alerts | 5 | LOW | `no-array-index-as-key` | DONE |
| 012 | Use a stable key for ISS trajectory segments | 5 | LOW | `no-array-index-as-key` | DONE |
| 013 | Use a Set for compare-page ids | 5 | LOW | `js-set-map-lookups` | DONE |
| 014 | Use a Set for weather-alert tag checks (optional) | 6 | LOW | `js-set-map-lookups` | DONE |
| 015 | Load the sky catalog with SWR (optional) | 6 | LOW | `no-fetch-in-effect` | DONE |

## Recommended order and dependencies

- **Phase 1 — correctness**: 001 → 002 → 003. 002 and 003 touch the same file but are independent; 003 is a one-line deletion.
- **Phase 2 — context providers**: 004 → 005 → 006 → 007. All independent.
- **Phase 3 — Zod 4**: 008. Independent, but run the full test/build because schemas sit on the API boundary.
- **Phase 4 — sky-map interaction**: 009 → 010. **010 depends on 009** if it uses the new `updateHover` helper; otherwise use `setHoverId(null)`.
- **Phase 5 — keys and lookups**: 011, 012, 013. Independent.
- **Phase 6 — optional low-value**: 014, 015. Both are safe to skip; 015 also removes the per-mount catalog refetch by caching in SWR, so it has the best value of the two.

## Notes

- Do not disable a rule or suppress a diagnostic to close a plan.
- If the code has drifted from commit `464450c`, stop and report the drift instead of improvising.
- For performance plans (002, 004, 006), use React DevTools “Highlight updates” to confirm the provider no longer re-renders consumers on unrelated parent renders.
- `014` is intentionally marked optional: the alert list is at most a handful of items and is recomputed only when weather data changes. The canonical Set fix touches ~38 `list.push` sites, so the churn outweighs the measured gain unless a zero-finding score is required.
- `015` is optional for the diagnostic but is the only plan with a user-visible network win: the sky catalog currently refetches ~5 static JSON files on every mount.
