# Phase 2 Report: Sky Map Core UX

Date: 2027-01-02
Scope: Phase 2 of the roadmap in `DECISIONS.md`. No Stellarium or Stardroid source, assets, prose, or translations were copied; catalog data now comes from license-compatible primary sources, and implementation follows papers, standards, and documented APIs.

---

## 1. Summary

Phase 2 shipped the sky map core UX, fixed the two performance hot spots measured in Phase 1, and resolved the D2 catalog provenance risk. Unit tests grew from 12 files / 121 tests to **14 files / 149 tests**, all gates pass, and the browser verification pass is **117/117 checks** on mobile (390×844) and desktop (1280×900).

| Item | Status | Key files |
|---|---|---|
| Phase 1 hot Spots: time-play and top-down drag performance | Done | `SkyMapView.tsx`, `immersive/SkyImmersiveView.tsx`, `utils/astronomy.ts`, `skyBodies.ts`, `SkyMapPage.tsx` |
| Catalog provenance migration (D2) | Done | `scripts/convert-skymap.py`, `public/data/skymap/*.json`, `CREDITS.md`, `docs/LICENSE-CHECKLIST.md`, `scripts/check-provenance.mjs` |
| Time-travel redesign (date/time picker, presets, speed ladder, anchors) | Done | `features/skymap/timeTravel.ts`, `skyTime.ts`, `SkyControls.tsx`, `SkyMapPage.tsx` |
| Search: RA/Dec entry, bearing arrow, crosshair, auto-enable hidden layer | Done | `features/skymap/search.ts`, `SkySearch.tsx`, `SkyMapPage.tsx` |
| Moons and Pluto surfaced in map, search, cards | Done | `skyBodies.ts`, `utils/astronomy.ts`, `objects.json`, `objectDetails.ts`, both sky views |
| Top-down zoom/FOV, inertial pan, zoom-scaled labels | Done | `SkyMapView.tsx` |
| Optional sky gradient and Milky Way band | Done | `skyFeatures.ts`, both sky views, `SkyControls.tsx` |
| Renderer-level red night mode with 3 dim levels | Done | `skyPalette.ts`, both sky views, `SkyControls.tsx`, `SkyMapPage.tsx` |
| Rich info card (photo, credit, fun fact, see-also, share, find in sky) | Done | `SkyObjectCard.tsx`, `objectDetails.ts`, `objects.json`, `SkyMapPage.tsx` |
| Verification (unit, type, lint, build, browser checks, perf) | Done | tests under `src/features/skymap/`, `scripts/perf-skymap.mjs` |

One Phase 1 proposed item was dropped rather than built: time-travel trails. The dead `SkyLayers.trails`, `SkyTrail`, and `formatTrailLabel` code was removed; time travel is offset-based with anchors and no trail layer.

---

## 2. Phase 1 hot spots and catalog provenance

### 2.1 Time-play and top-down drag performance

The Phase 1 baseline showed time-play p95 at 606.7 ms (immersive) and 743.5 ms (top-down), and top-down drag at 566.6 ms under 4× CPU throttling. Two changes removed most of that cost:

- **Current-position helpers:** `calcSunPositionNow`, `calcMoonPositionNow`, and `calcPlanetPositionsNow` in `src/utils/astronomy.ts` skip rise/set searches and altitude sampling when the map only needs current alt/az. `useSkyBodies` on the sky map uses these helpers.
- **Cached parent vectors:** `skyBodies.computeMoonPositions` computes each parent planet's geocentric `GeoVector` once per update and reuses it for all moons of that planet.
- **Cheaper redraws:** the top-down renderer uses a CSS-transformed canvas preview while dragging or coasting under inertia and runs the full redraw on settle, and the top-down catalog drawing batches stars by tone rather than issuing one path per star. The immersive WebGL2 path updates uniforms rather than rebuilding scene geometry for time/dim/night changes. Play uses the redesigned speed ladder (15 simulated minutes per 500 ms tick at 1×) instead of the old fixed 250 ms tick.

Measured p95 frame times (4× CPU throttle, 390×844, DPR 2, full catalog):

| View / phase | Phase 1 p95 | Phase 2 p95 | Phase 1 fps | Phase 2 fps |
|---|---:|---:|---:|---:|
| Immersive idle | 33.4 ms | 16.8 ms | 48.5 | 60.0 |
| Immersive drag | 33.3 ms | 16.9 ms | 55.1 | 58.7 |
| Immersive time play | 606.7 ms | 37.6 ms | 4.3 | 43.3 |
| Top-down idle | 16.8 ms | 16.8 ms | 60.0 | 60.0 |
| Top-down drag | 566.6 ms | 16.8 ms | 6.9 | 59.8 |
| Top-down time play | 743.5 ms | 56.6 ms | 4.2 | 34.5 |

Max frame times in the Phase 2 run: immersive play 183.3 ms, top-down play 300.1 ms, drags 33.6 ms / 33.5 ms. Occasional play spikes remain, but they no longer dominate the measurement.

### 2.2 Catalog provenance migration (D2 resolved)

`scripts/convert-skymap.py` now builds every file in `public/data/skymap/` from license-compatible primary sources:

- **Stars:** HYG Database v4.1, 6,014 stars (523 at magnitude ≤ 4); IDs preserved (e.g. `star/sirius`, `Alpha Canis Majoris`); `distLy` derived from HYG distance in parsecs × 3.26156. CC BY-SA 4.0.
- **Deep-sky objects:** OpenNGC, 512 DSOs with names, designations, and sizes. CC BY-SA 4.0.
- **Constellation figures:** d3-celestial `d3-constellations.json` and `constellations.lines.json`, 89 figures (Serpens split into `serpens_caput`/`serpens_cauda`). BSD-3-Clause.
- **Registry bodies and showers:** 36 objects — Sun, Moon, 16 planetary moons, 7 planets, Pluto, and 10 meteor showers (factual IMO data). Moons use JPL SSD planetary satellite mean elements.
- **Media:** 42 entries, 31 with NASA Image and Video Library photos; M45 was excluded because it is not an OpenNGC entry.

No Stellarium- or Stardroid-derived rows remain. `CREDITS.md` records every source and license, `docs/LICENSE-CHECKLIST.md` registers the generated assets, and `scripts/check-provenance.mjs` now requires 17 credit markers. D2 is recorded as resolved in `DECISIONS.md`.

---

## 3. Core UX changes

### 3.1 Time travel

`timeTravel.ts` provides a ±7-day clamp, a speed ladder (`1×` = 15 min / 500 ms, `4×` = 60 min / 250 ms, `16×` = 240 min / 200 ms), presets (`Now`, `−1d`, `+1h`, `+6h`, `+1d`), anchors (`−7d`, `−1d`, `Now`, `+1d`, `+7d`), and offset formatting with a true minus sign (`+30m`, `+6h`, `−7d`). `skyTime.ts` adds `formatDateTimeInput`/`parseDateTimeInput` for a location-timezone `datetime-local` picker; values outside ±7 days clamp. The old separate Now button in the play row was removed because the `Now` preset resets the same state.

### 3.2 Search

- RA/Dec entry accepts sexagesimal and decimal forms (`5h35m -5°23'`, `05:35 -05:23`, `83.75 -5.38`), producing synthetic `coord/<ra>/<dec>` results labelled **Coordinates**.
- Results show a crosshair icon, object kind, altitude, and a bearing arrow; the arrow rotation is `azimuth − 45°` because Lucide's `Navigation` tip points 45° clockwise from north.
- Selecting a result centers/focuses it in both views, auto-enables the layer that contains it when hidden (stars, constellations, deep sky, solar system, meteors), and switches to a visible layer for the object kind.
- Name matching is Greek/diacritic normalized; moon entries carry a `parentId` (`planet/<parent>`), and search supports `dwarf_planet` and `coordinates` kinds.

### 3.3 Moons and Pluto

`skyBodies.ts` solves Kepler's equation for each moon's JPL mean elements, rotates the planetocentric offset to the equatorial frame, and adds it to astronomy-engine's geocentric parent vector. It returns RA/Dec, alt/az, separation, angular diameter, and phase (inheriting the parent's phase where relevant). Pluto is computed through astronomy-engine with a 1,188.3 km radius and registered as a dwarf planet. Moons are drawn in both views, surfaced in search, and shown in info cards as “Moon of <planet>”. See D11 for the precision contract.

### 3.4 Top-down view

Top-down gained zoom from 1× to 4× (buttons, wheel, pinch, keyboard), inertial panning with velocity decay, and labels that scale with zoom (`min(1.8, max(1, √zoom))`). Labels and controls keep the 44×44 px mobile floor. Deep-sky and constellation rendering use the shared precession horizon frame as before.

### 3.5 Night mode, sky gradient, Milky Way

- Night mode is renderer-level: the top-down 2D canvas uses `NIGHT_RED` through `skyRenderPalette`, while the immersive WebGL2 shader receives `uNight`, `uTint`, and `uDim` uniforms. The stage carries no CSS `filter` (verified in the browser pass: `filter: none`, canvas present).
- Three dim levels: High = 1, Med = 0.65, Low = 0.4; dim controls are disabled unless night mode is on, and the effective dim passed to renderers is 1 when off.
- Sky gradient and Milky Way are optional layer toggles. The Milky Way uses three galactic-plane rings (b = −4°, 0°, +4°) sampled every 3° and converted to equatorial coordinates by `galacticToEquatorial`.
- Legend and help copy mention “Moon or planetary moon”, night mode, gradient, Milky Way, and Pluto.

### 3.6 Rich info card

- Photos are hotlinked from NASA's Image and Video Library with `srcset` (`~thumb.jpg` 320w, `~small.jpg` 640w) and `sizes="(min-width: 640px) 320px, 92vw"`; each has alt text, credit, and a source link. Photos fail closed: on error the figure is removed rather than showing a broken frame.
- Cards carry a description and fun fact, data rows (magnitude, RA/Dec, altitude, azimuth, angular size, phase, distance where available), and see-also chips that navigate to related catalog objects.
- **Find in sky** re-centers the selected object. On phones, selecting from search scrolls the card into view only when it would otherwise sit off-screen, respecting reduced-motion preferences.
- **Share** prefers `navigator.share` with title/text/URL, falls back to `navigator.clipboard.writeText`, and reports “Link copied”, “Shared”, or “Share unavailable” with a 2.2 s reset.

---

## 4. Verification

### 4.1 Unit tests

`npm test`: **14 files, 149 tests** pass (Phase 1: 12 / 121). New coverage includes:

- `skyFeatures.test.ts`: galactic-to-equatorial conversion and Milky Way ring sampling/ordering.
- `skyBodies.test.ts`: moon positions resolve, inherit parent phase, and stay within plausible angular separation; Earth's Moon has no parent offset.
- `skyTime.test.ts`: `datetime-local` formatting/parsing across timezones and round-trips.
- `catalog.test.ts`: ≥40 media entries and ≥30 with photos; media keys and see-also targets resolve; NASA image URL shape; registry moon parents are bare planet names; Pluto present; moon/star/DSO counts and invariants.
- `objectDetails.test.ts`: photo/credit/see-also, moons, Pluto, coordinate targets.
- `search.test.ts`: coordinate parsing (sexagesimal/decimal), coordinate IDs round-trip, dwarf-planet and moon parent results, Greek/diacritic matching.

### 4.2 Browser verification

A scratch Playwright pass (not committed; `out/` is gitignored) ran against the production preview at 390×844 and 1280×900 with all external APIs blocked except `images-assets.nasa.gov`:

- **117/117 checks pass**, 0 console errors (after excluding the expected blocked-API failures).
- No horizontal overflow at mobile or desktop widths, including with cards open.
- No functional text below 12px; all visible targets inside `<main>` meet the 44px mobile floor (the site-wide header search sits outside `<main>` and is outside Phase 2 scope).
- Mobile: toggling Gradient and Milky Way layers; night-mode press state; dim controls disabled/enabled by night mode; selecting Low dim; renderer-level check (`filter: none`, canvas present); Play advances the offset to `+30m`; Now resets; date picker shows location wall time and jumps to `−2d`; preset `+6h`; speed ladder selects `16×`.
- Mobile and desktop: bearing arrow and altitude in search results; Sirius card description/rows/fun fact/actions; Share clipboard fallback and Web Share path (stubbed in the test); coordinate search `5h35m -5°23'` produces a Coordinates card; Titan card identifies “Moon of Saturn”; Pluto card has responsive photo, loads, and links credit to `images.nasa.gov`; Andromeda card has responsive photo, fun fact, see-also chip navigates to the constellation card.
- Desktop: view switcher between top-down and immersive; top-down zoom controls; legend lists “Moon or planetary moon”; help mentions coordinates, night mode, gradient, Milky Way, and Pluto.

### 4.3 Performance

`npm run perf:skymap` (latest run `2027-01-02T03:24:26.616Z`), same environment as Phase 1: Chrome 150 headless, Windows, Intel UHD (ANGLE D3D11), 390×844, DPR 2, mobile/touch, 4× CPU throttle, cache disabled, external requests blocked, New Delhi, 0 console errors, 9 external API requests blocked, WebGL2 available.

| Metric | Phase 1 baseline | Phase 2 | Change |
|---|---:|---:|---:|
| Response end | 13.7 ms | 18.9 ms | +5.2 ms |
| DOMContentLoaded / load | 880.3 / 880.5 ms | 956.0 / 956.3 ms | +75.7 ms |
| First Contentful Paint | 2,396 ms | 2,408 ms | +12 ms |
| Catalog ready (full projection) | 4,943 ms | 3,994 ms | −949 ms |
| Total local transfer | 791.5 KiB | 914.3 KiB | +122.8 KiB |
| Sky catalog transfer | 169.9 KiB | 280.4 KiB | +110.5 KiB |
| Largest resource | `recharts` 144.0 kB | `stars.full.json` 219.9 KiB | new largest |

Catalog transfer grew because the map now loads the full HYG star catalog with distances plus the expanded DSO, constellation, and media metadata (catalog breakdown: `stars.full.json` 219.9 KiB, `stars.bright.json` 26.4 KiB, `dso.json` 18.4 KiB, `constellations.json` 10.3 KiB, `objects.json` 5.5 KiB). Catalog-ready still improved by ~0.95 s because rendering/moon work was reduced. FCP is essentially unchanged, and total transfer grew ~16%.

Frame timing comparison is in §2.1; the saved JSON is `out/perf/skymap.json`.

---

## 5. Assets and licensing

- **Catalog sources (D2 resolved):** HYG v4.1 (stars, CC BY-SA 4.0), OpenNGC (DSOs, CC BY-SA 4.0), d3-celestial constellation figures (BSD-3-Clause), JPL SSD planetary satellite mean elements, and factual IMO meteor-shower data. Attribution and links are in `CREDITS.md`; the asset register and derived-data checklist are in `docs/LICENSE-CHECKLIST.md`.
- **Info-card photos (D13):** NASA Image and Video Library (`images.nasa.gov` / `images-assets.nasa.gov`), hotlinked with responsive `~thumb`/`~small` variants, no vendored full-size images. 42 media entries, 31 photos; each entry carries credit, alt text, and source link. The generated photo URLs returned HTTP 200 for thumb/small variants; headless browser checks loaded Pluto and M31 photos successfully and verified the failure fallback removes the figure.
- **Provenance guard:** `npm run check:licenses` passes with 39 direct dependencies and 17 required credit markers; `react-leaflet` remains the only flagged dependency, accepted under D8.
- **Reference-project rule (D1):** no GPL code, assets, prose, or translations copied. D11 records the moon-position precision contract; D12 records renderer-level night mode; D13 records NASA media usage.

---

## 6. Final gates

| Check | Command | Result |
|---|---|---|
| Type-check | `npm run typecheck` | Pass |
| Unit tests | `npm test` | Pass: **14 files, 149 tests** |
| Lint | `npm run lint` | 0 errors, 3 pre-existing `react-refresh/only-export-components` warnings |
| Production build | `npm run build` | Pass; same warnings (`recharts` > 500 kB, circular `leaflet -> react-vendor -> leaflet`) |
| License/provenance | `npm run check:licenses` | Pass: 39 dependencies, 17 credit markers; `react-leaflet` flagged per D8 |
| Browser verification | scratch Playwright pass | **117/117 checks** pass, 0 console errors |
| Performance | `npm run perf:skymap` | Saved to `out/perf/skymap.json`; numbers above |

### Bundle delta (Phase 1 → Phase 2)

| Asset | Phase 1 (raw / gzip) | Phase 2 (raw / gzip) |
|---|---|---|
| All `dist/assets` | 1,771.9 / 546.7 KiB | 1,809.9 / 558.4 KiB |
| `SkyMapPage` | 74.1 / 24.6 KiB | 107.1 / 35.1 KiB |
| `astronomy` shared chunk | 67.5 / 28.7 KiB | 65.9 / 28.1 KiB |
| `recharts` | 516.8 / 143.7 KiB | 504.7 / 140.3 KiB |
| `index` | 165.2 / 51.3 KiB | 161.3 / 50.1 KiB (plus 172.0 / 31.9 KiB CSS) |
| `react-vendor` | 237.5 / 76.8 KiB | 232.0 / 75.0 KiB |
| `utils` | 70.1 / 27.1 KiB | 68.5 / 26.4 KiB |

The ~33 KiB raw growth in `SkyMapPage` is the time-travel UI, search coordinates/bearing, moon/Pluto rendering, night-mode/dim controls, top-down zoom/inertia, sky-gradient/Milky Way layers, and photo card. All assets combined grew ~38 KiB raw / ~11.7 KiB gzip.

---

## 7. Phase 3 hand-off notes

Carry forward into the weather-aware observing planner:

1. **Moon positional precision** (D11) is visibility-grade. Use a validated satellite ephemeris before displaying occultation/transit/eclipse times or minute-level satellite events.
2. **Time-travel state is offset-only** (±7 days, presets, speed ladder, anchors). Phase 3 timeline/observability graphs can drive the same offset or introduce an absolute-time contract; avoid duplicating location-timezone logic (`skyTime.ts`).
3. **Top-down time play still has spikes** (p95 56.6 ms, max 300.1 ms under 4× CPU throttle). If Phase 3 adds altitude graphs and cloud overlays on the map, profile redraw work and consider keeping chart updates outside the map canvas path.
4. **Catalog weight** is now ~280 KiB transfer because the full star catalog loads for the map. If Phase 3 adds weather/observability data per object, keep it out of the initial catalog or lazy-load per selected object.
5. **Info-card photos are hotlinked** from `images-assets.nasa.gov`. If offline/PWA support lands in Phase 5, decide whether to cache selected thumbnails; CSP/network policies must allow that origin.
6. **Re-run `npm run perf:skymap`** after each map change and compare `out/perf/skymap.json` against the Phase 2 numbers above.
