# Phase 1 Report: Accuracy and Trust

Date: 2027-01-01
Scope: Phase 1 of the roadmap in `DECISIONS.md`. No Stellarium or Stardroid source, assets, prose, or translations were copied; implementation follows papers/standards and astronomy-engine APIs.

---

## 1. Summary

Phase 1 delivered the seven accuracy, trust, and guardrail items from the Phase 0 backlog. Unit tests grew from 9 files / 70 tests to **12 files / 121 tests**, and all gates pass. The largest accuracy win is precession: full-catalog alt/az error versus astronomy-engine dropped from **mean 0.29° / max 0.38°** to **mean 0.0048° / max 0.0077°** at 2026-12-01.

| Item | Status | Key files |
|---|---|---|
| Shared precession across map, ecliptic, labels, info cards | Done | `features/skymap/skyMath.ts`, `SkyMapView.tsx`, `immersive/SkyImmersiveView.tsx`, `objectDetails.ts` |
| Location-timezone display | Done | `features/skymap/skyTime.ts`, `SkyControls.tsx`, `SkyMapPage.tsx`, `objectDetails.ts` |
| Unified refraction + elevation horizon dip | Done | `utils/atmosphere.ts`, `utils/astronomy.ts`, `utils/celestial.ts`, `skyMath.ts` |
| Golden ephemeris tests incl. polar and rise/set cross-checks | Done | `utils/astronomy.test.ts`, `utils/atmosphere.test.ts`, `skyMath.test.ts`, `objectDetails.test.ts` |
| True angular size with legibility floor | Done | `features/skymap/horizon.ts`, both sky views, `objectDetails.ts`, `utils/astronomy.ts` |
| Browser performance harness | Done | `scripts/perf-skymap.mjs` (`npm run perf:skymap`) |
| License/provenance guardrails + moon asset replacement | Done | `CREDITS.md`, `docs/LICENSE-CHECKLIST.md`, `scripts/check-provenance.mjs`, `.github/workflows/ci.yml`, `public/moon-*.webp` |

---

## 2. Accuracy and trust changes

### 2.1 Precession (A1, A5)

`createHorizonFrame(date, lat, lon, elevationM)` computes astronomy-engine's `Rotation_EQJ_EQD` once per time/location update and stores the 3×3 matrix. `fromJ2000(ra, dec)` rotates the unit vector directly (`v' = rot * v`), projects through mean sidereal time, and applies the shared apparent-altitude policy. Both renderers, the ecliptic sampler, labels/hits, and info-card alt/az use this frame. No per-frame precession cost is paid on drag; the matrix is rebuilt only on time/location changes.

**Measured accuracy** — all 5,998 stars in `stars.full.json`, 2026-12-01T22:00Z, London (51.5074°N, 0.1278°W), compared with astronomy-engine `Equator(..., true, true)` + `Horizon(..., "normal")`:

| Metric | Before (raw J2000) | After (shared frame) |
|---|---|---|
| Mean alt/az separation | 0.29° | 0.0048° |
| Maximum separation | 0.38° | 0.0077° |
| Worst star | — | `star/j164536+010112` |

The remaining 0.0048° mean is the expected model difference (sidereal time approximation, nutation/aberration handling) and is inside the D3 target of 0.05°. Unit tests check reference stars at 2026-03-20, 2026-12-01, and 2040-06-21, plus precessed-input equivalence and the ecliptic staying on the Sun's apparent track. Desktop microbenchmark from Phase 0: shared matrix projection adds ~1.0 ms over raw projection for the full catalog (3.08 ms vs 2.08 ms).

### 2.2 One horizon physics policy (A3, A4; D4)

`src/utils/atmosphere.ts` is now the single source for:

- `airDensity(elevationM)` — density ratio used to scale refraction with altitude.
- `refractionLiftDeg(alt, density)` — Bennett-style refraction lift near the horizon, scaling down with density.
- `apparentAltitudeDeg(geometricAlt, elevationM, density)` — apparent altitude for **all** objects: Sun, Moon, planets, stars, DSOs, and radiants.
- `horizonDipDeg(elevationM)` / `horizonAltitudeDeg(elevationM)` — geometric horizon dip from observer elevation (`k = 0.175 × (1 − (6.5e-3 / 283.15) × (h / 3))^3.256`); 4,000 m gives −2.2128°.
- `geometricAltitudeForApparent` and `searchApparentRiseSet` — invert the same model and search with `SearchAltitude` at the apparent horizon.

Consumers:

- `createHorizonFrame` stores `horizonAltDeg`; `horizonDim(alt, horizonAltDeg)` handles below-horizon dimming in both renderers, and labels/filters use the same threshold.
- `utils/astronomy.ts` uses `apparentHorizon()` and `searchApparentRiseSet` for Sun, Moon, and planets; `utils/celestial.ts` uses the same rise/set path for Moon and planets.
- `objectDetails.ts` reports altitude above the dipped horizon and rise/set in the selected timezone.
- WebGL shader depth and top-down dimming both shift by `horizonAltDeg`.

Evidence: `atmosphere.test.ts` matches `Horizon(..., "normal")` at sea level, shows earlier rise at altitude, and returns `null` for polar day/night. `astronomy.test.ts` cross-checks Sun/Moon rise/set against `SearchRiseSet` (within one minute at sea level; two minutes at 4,000 m). `skyMath.test.ts` covers dipped horizon at 4,000 m and rise/set at mid-latitude and polar cases. D4 is recorded as accepted.

### 2.3 Location timezone (A2; D5)

`src/features/skymap/skyTime.ts` provides `formatClockTime`, `formatDayMonth`, `formatEventTime`, and `localDateKey`, all using `Intl.DateTimeFormat` with the selected location's IANA timezone (from `ResultType.timezone`, fallback to device timezone for invalid/missing values).

- Sky map clock, date, time-travel labels, and rise/set rows use the location timezone.
- Same-day vs next-day event labels compare `YYYY-MM-DD` keys in the location timezone, not UTC/device time.
- Tests cover `Asia/Kolkata` (+5:30), `Asia/Kathmandu` (+5:45), `Pacific/Chatham` (+12:45/+13:45), and `America/New_York` DST transition on 2026-03-08.

### 2.4 Golden ephemeris tests (A7, A9, A10)

`src/utils/astronomy.test.ts` adds 20 tests with fixed dates and locations covering:

- Sun position, sunrise/sunset/twilight, day length, altitude effect, polar day/night.
- Sun and Moon rise/set cross-checks against astronomy-engine `SearchRiseSet`.
- Moon position, phase/illumination, angular diameter, rise/set.
- All seven planets: position, magnitude, phase, angular diameter, shared apparent-horizon status.
- Almanac: 2026 eclipses in order, next season, next rise/set window.

Combined with `atmosphere.test.ts` (18 tests), `skyMath.test.ts`, and `objectDetails.test.ts`, the suite now has 121 tests and covers polar cases, high elevation, and cross-checks between independent rise/set paths.

### 2.5 True angular size with legibility floor (A8)

`utils/astronomy.ts` now returns `angularDiameterDeg` for the Sun, Moon, and planets using their ephemeris distance and physical radii. `features/skymap/horizon.ts` adds:

- `apparentRadiusPx(angularDiameterDeg, floorPx, pxPerDeg)` — true angular radius, clamped to the legibility floor.
- `apparentScreenRadiusPx(angularDiameterDeg, floorPx, fovDeg, viewportPx)` — perspective projection for the immersive view, clamped to the floor.

Both renderers use these radii; planets keep a minimum tap/click target. Info cards show true angular size in arcminutes/arcseconds. Tests cover true-size scaling above the floor, tiny/missing/NaN sizes, and floor behavior at minimum zoom.

---

## 3. Performance harness and Phase 1 baseline

Script: `scripts/perf-skymap.mjs` (`npm run perf:skymap`). Run `npm run build` first. The script starts a local Vite preview server on a free port, launches Chrome through `playwright-core`, and writes `out/perf/skymap.json` plus a timestamped copy. External requests are blocked so measurements are deterministic and local-only.

**Environment:** Chrome 150.0.7871.115 (headless), Windows, Intel UHD Graphics (ANGLE D3D11), 390×844 viewport, DPR 2, mobile/touch, 4× CPU throttling, cache disabled, full catalog (5,998 stars). New Delhi location. 9 external API requests blocked; 0 console errors after filtering expected `net::ERR_FAILED` from blocked APIs.

### Load and transfer

| Metric | Value |
|---|---|
| Response end | 13.7 ms |
| DOMContentLoaded / load | 880.3 ms / 880.5 ms |
| First Contentful Paint | 2,396 ms |
| Catalog ready (full 5,998 stars projected) | 4,943 ms |
| Total local transfer | 791.5 KiB |
| Sky catalog transfer | 169.9 KiB |
| Largest resource | `recharts` chunk, 144.0 kB transfer |

### Frame timing (ms)

| View / phase | Frames | p50 | p95 | max | mean | fps |
|---|---:|---:|---:|---:|---:|---:|
| Immersive idle | 59 | 16.7 | 33.4 | 66.7 | 20.62 | 48.5 |
| Immersive drag | 351 | 16.7 | 33.3 | 83.2 | 18.14 | 55.1 |
| Immersive time play | 15 | 50.0 | 606.7 | 700.1 | 232.23 | 4.3 |
| Top-down idle | 72 | 16.7 | 16.8 | 16.9 | 16.67 | 60.0 |
| Top-down drag | 312 | 16.7 | 566.6 | 1,133.3 | 145.14 | 6.9 |
| Top-down time play | 15 | 33.3 | 743.5 | 766.9 | 237.77 | 4.2 |

Interpretation and follow-ups:

- Immersive drag is smooth on the GPU path (p95 ~33 ms at 4× throttle); WebGL2 was available.
- **Time play is the clearest hot spot** in both views: the 250 ms tick recomputes precession/projection for the full catalog and redraws on the main thread. At 4× throttle each tick is ~230 ms mean frame time. Phase 2 should move the time update off the render path or coalesce ticks (and cache the frame when only the clock label changes).
- **Top-down drag** is also heavy at DPR 2 with the full catalog: the 2D canvas redraw on every pointer move blocks the main thread under throttling (harness took 45 s to deliver the 1.8 s drag). Phase 2 candidates: lower internal resolution while dragging, dirty-region/offscreen layers, or moving the top-down projection to WebGL.
- Catalog-ready time (4.9 s under 4× throttle) is dominated by parse/projection; the Phase 0 microbenchmark puts projection at ~3 ms on desktop, so the remaining cost is network/parse/main-thread scheduling. `stars.full.json` is 138 kB transfer.
- No Phase 0 frame-time baseline existed (the harness was a Phase 1 deliverable), so these numbers are the first baseline; re-run after Phase 2 changes.

---

## 4. Assets and licensing

- **Moon imagery (D9 resolved):** all 8 `public/moon-*.webp` files replaced with 640×640 WebP extracts from NASA SVS "Moon Phase and Libration, 2026" (SVS5587, public domain; NASA SVS / Ernie Wright, via Wikimedia Commons). Asset weight fell from **1.83 MiB (8 files) to 211 KiB (216,104 bytes)**. The Phase 0 audit's count of 7 files was corrected in the addendum. Existing `public/moon-*.svg` fallbacks are Meteocons icons (MIT), now reflected in `CREDITS.md` and `LICENSE-CHECKLIST.md`.
- **ISS marker:** confirmed public domain (NASA, via Wikimedia Commons `International_Space_Station.svg`); credit updated in `CREDITS.md`.
- **Credits registry:** `CREDITS.md` now includes the NASA SVS source URL, Wikimedia file link, author credit, license note, and links to `docs/LICENSE-CHECKLIST.md`.
- **Provenance guard:** `docs/LICENSE-CHECKLIST.md` is the PR checklist and asset/license register. `scripts/check-provenance.mjs` (`npm run check:licenses`) checks all direct dependency licenses against an allowlist and verifies 11 required credit markers in `CREDITS.md`. It passes (39 direct dependencies; `react-leaflet` flagged and accepted under D8). The check runs in CI before lint.
- **Reference-project rule (D1):** no GPL code/assets/text copied. `skyMath.ts` remains an independent implementation citing Meeus/astronomy-engine; catalog migration to primary sources is a Phase 2 item (D2).

---

## 5. Final gates

| Check | Command | Result |
|---|---|---|
| Type-check | `npm run typecheck` | Pass |
| Unit tests | `npm test` | Pass: **12 files, 121 tests** |
| Lint | `npm run lint` | 0 errors, 3 pre-existing `react-refresh/only-export-components` warnings |
| Production build | `npm run build` | Pass; same two warnings as Phase 0 (`recharts` > 500 kB, circular `leaflet -> react-vendor -> leaflet`) |
| License/provenance | `npm run check:licenses` | Pass: 39 dependencies, 11 credit markers; `react-leaflet` flagged per D8 |

### Bundle delta (Phase 0 baseline -> Phase 1)

| Asset | Before (raw / gzip) | After (raw / gzip) |
|---|---|---|
| All `dist/assets` | 1,767.7 / 544.0 KiB | 1,771.9 / 546.7 KiB |
| `SkyMapPage` | 71.3 / 23.7 KiB | 74.1 / 24.6 KiB |
| `astronomy` shared chunk | 68.0 / 28.9 KiB | 67.5 / 28.7 KiB |
| `recharts` | 516.8 / 143.7 KiB | 516.8 / 143.7 KiB |
| `index` | 165.2 / 51.3 KiB | 165.2 / 51.3 KiB |
| `react-vendor` | 237.5 / 76.8 KiB | 237.5 / 76.8 KiB |
| `utils` | 70.1 / 27.1 KiB | 70.1 / 27.1 KiB |

The ~2.8 KiB raw growth in `SkyMapPage` is the new frame/timezone/angular-size UI and renderer logic; moon imagery saved ~1.6 MiB of static assets.

---

## 6. Phase 2 hand-off notes

Carry forward from the Phase 1 baseline:

1. Coalesce/move time-play updates; cache unchanged projections.
2. Optimize top-down drag under throttling (resolution, layers, or GPU).
3. Migrate catalog generation to primary sources (D2) before adding moons/dwarf planets to the map.
4. Add rich info-card imagery with responsive/AVIF/WebP variants; moon assets are already 640×640.
5. Re-run `npm run perf:skymap` after each map change and compare `out/perf/skymap.json`.
