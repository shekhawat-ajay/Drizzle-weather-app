# DESIGN.md — Drizzle

Design system contract for the Drizzle weather & astronomy dashboard.
This file is normative. When code and this document disagree, the code is wrong.

**Mode:** Operate (task completion, scanning, instrument-grade density).
**Surface:** Mobile-first, dark, night-vision-safe astronomy and weather utility.
**Personality:** Instrument · Midnight · Amber.
**Astronomy palette:** graphite base · steel primary · amber accent (no violet).
**Accessibility floor:** WCAG 2.2 AA. Contrast is non-negotiable.

---

## 1. Non-negotiable rules

1. **daisyUI first.** Every interactive control and every container uses a daisyUI
   component class: `btn`, `card`, `input`, `select`, `textarea`, `modal`, `badge`,
   `table`, `tabs`, `alert`, `progress`, `tooltip`, `collapse`, `dropdown`, `menu`,
   `navbar`, `drawer`, `skeleton`, `stats`, `timeline`, `toggle`, `range`, `join`,
   `indicator`, `avatar`, `loading`.
2. **Tokens only for color.** Color comes from semantic theme tokens
   (`bg-base-100`, `bg-base-200`, `bg-base-300`, `text-base-content`, `text-primary`,
   `border-base-content/10`, `btn-primary`). No color is ever written as a raw value.
3. **No raw palette utilities.** `bg-slate-950`, `text-cyan-400`, `border-violet-500`,
   `from-sky-500`, `text-white`, `bg-black` are banned. They do not follow the theme
   and they break night vision.
4. **No hardcoded color values.** Hex, `rgb()`, `hsl()`, and `oklch()` literals are
   banned outside `src/index.css` theme declarations and the chart palette module
   (§9.3).
5. **Custom Tailwind is for layout and type only.** Grid, flex, gap, padding, margin,
   max-width, column spans, overflow, scroll-snap, breakpoints, and typography
   utilities are allowed. Custom utilities may never re-implement a daisyUI
   component's look (card shell, button, input, badge, modal, table, alert).
6. **One card, one job.** A `card` never contains another `card` as its primary
   child. Use borders, dividers, or a nested `bg-base-300` surface *inside* the
   parent card's padding instead of stacking raised containers.
7. **One primary action per view.** A screen has at most one `btn-primary`. Secondary
   actions are `btn-ghost`, `btn-outline`, or `btn-soft`.
8. **Nothing load-bearing below 12px.** Functional text (`text-xs` = 12px) is the
   floor. `text-[10px]`, `text-[9px]`, and `text-[8px]` are banned. Chart axis labels
   are the only exception, and only when the same data is available in text.
9. **Muted text has a floor.** Functional text may use `text-base-content/60` at
   minimum. `/50`, `/40`, `/30` are decorative only — never for labels, units,
   timestamps, values, or helper copy.
10. **Never ship a heading skip.** Each route has exactly one visible `h2` page
    title, sections use `h3`, and cards use `h3`/`h4` in order. The global wordmark
    is the only `h1`.
11. **No unlabeled controls.** Icon-only buttons need `aria-label`. Nav groups need
    `aria-label` + current state. Toggles need `aria-pressed` or `role="switch"`.
12. **Tap targets ≥ 44×44px on mobile.** WCAG 2.2 SC 2.5.8 (24px) is the legal floor;
    44px is the product floor. If a visual control is smaller, pad its hit area.

---

## 2. Design principles

### 2.1 Whitespace is structure
- Space groups; lines separate. Prefer a 16–24px gap between sections and an 8–12px
  gap within a group.
- Density is earned by alignment, not by shrinking type. If a block feels crowded,
  remove content or split the card — do not drop below `text-xs`.
- Page rhythm: `gap-4` between route blocks, `p-4 sm:p-5` inside cards, `p-6 sm:p-8`
  only for hero/empty states.

### 2.2 Hierarchy is a single claim per screen
- Each route answers one question first (e.g. Weather → "what is it like now?",
  Overview → "is tonight good for observing?").
- The single largest element is the answer. Everything else is supporting evidence
  and must be visually subordinate: smaller, quieter, or moved into disclosure.
- Rank by: size → weight → color → position. Never rank by adding a new accent color.

### 2.3 Alignment creates calm
- All content in a card aligns to one left edge. Numeric columns use
  `font-mono tabular-nums` and right-align.
- Stat grids use equal columns and equal padding. No card may have a different
  internal inset than its neighbor in the same grid.
- Avoid centered body copy longer than one line. Centered is for hero, empty states,
  and single-value readouts only.

### 2.4 Contrast is function
- Night-vision safety means *low luminance*, not *low contrast*. Keep the background
  dark and the text bright enough to read at 4.5:1.
- Do not use opacity to create hierarchy below the §1.9 floor. Use size, weight, and
  spacing instead.
- Decorative gradients may only use theme tokens and must never sit behind text at a
  contrast ratio under 4.5:1.

### 2.5 Remove clutter
- If a number does not change a decision, it is not on the first screen.
- No duplicate readouts of the same value in one viewport (e.g. stargazing score in a
  banner, a card, and a progress bar).
- No decorative badges that restate the parent label ("Live", "Up now" next to an
  already-green value) unless they encode a state change the user must act on.
- Progressive disclosure for methodology, formulas, and long explanatory copy:
  `collapse` / `details`, never a wall of text above the data.

---

## 3. Colors

### 3.1 Source of truth
All theme values live in `src/index.css`:

- `@plugin "daisyui/theme" { name: "mytheme" }` — Weather (default).
- `[data-app-theme="astronomy"]` — Astronomy overrides.

No component may define its own colors. If a new color role is needed, add a token to
both theme blocks, then use the token.

### 3.2 Allowed semantic tokens

| Purpose | Token utilities |
|---|---|
| Page background | `bg-base-100` |
| Card / panel | `bg-base-200` |
| Inset surface / track | `bg-base-300` |
| Primary text | `text-base-content` |
| Secondary text | `text-base-content/70` |
| Meta text (floor) | `text-base-content/60` |
| Hairline | `border-base-content/10` |
| Subtle hairline | `border-base-content/5` |
| Brand action | `btn-primary`, `text-primary`, `bg-primary`, `bg-primary/10` |
| Warm emphasis | `btn-accent`, `text-accent`, `bg-accent`, `bg-accent/10` |
| Neutral action | `btn-neutral`, `btn-ghost`, `btn-outline` |
| Status | `text-success`, `text-warning`, `text-error`, `text-info` (+ `badge-*`) |
| Weather condition | `bg-weather-*-day` / `bg-weather-*-night` for clear, cloudy, fog, rain, snow, storm |

Token opacity is allowed only at `/5`, `/10`, `/20`, `/40` (borders/surfaces) and
`/60`, `/70` (text). Never introduce new opacity steps ad hoc.

### 3.3 Night-vision rule
The astronomy theme's base surfaces stay at 11–22% lightness. Never raise a large
surface above `base-300`. Amber (`accent`) is the only warm emphasis and must stay
under ~10% of the visible area. No full-bleed bright panels, no white cards, no
saturated violet or cyan gradients.

The astronomy palette is a near-neutral graphite base. `primary` is desaturated
steel (≈215°, low chroma) for nominal/visible state; `accent` is amber (≈80°) for
caution and attention. Do not reintroduce a second hue or a violet cast in the
base tokens.

### 3.4 Theme switching
Every new component must render correctly under both themes without a conditional
color. Test both:

```
data-app-theme=""            → weather (cool slate / blue)
data-app-theme="astronomy"   → graphite / steel / amber
```

---

## 4. Components

### 4.1 Buttons
```html
<button class="btn btn-primary">Enable alerts</button>
<button class="btn btn-ghost btn-sm">Cancel</button>
<button class="btn btn-square btn-ghost" aria-label="Previous month">…</button>
```
- Sizes: `btn-sm` for toolbars, `btn-md` default, `btn-lg` for a single hero action.
- Never build a button from `<div>` + padding + `bg-*` + `rounded-*`.
- Icon-only → `btn-square` or `btn-circle` **and** `aria-label`.
- Disabled → `disabled` attribute; do not simulate with opacity classes.

### 4.2 Cards
```html
<div class="card bg-base-200 border border-base-content/10">
  <div class="card-body gap-3 p-4 sm:p-5">
    <h3 class="card-title text-base">Cloud cover</h3>
    <p class="text-sm text-base-content/70">…</p>
  </div>
</div>
```
- Use `card-body`; do not re-create padding/rounding by hand.
- `card` is the outermost container. Inside it, use `bg-base-300` inset blocks or
  `border-t` dividers — not another `card`.
- Cards in the same grid use the same inset and the same border treatment.
- `card-actions` for footer actions; do not float buttons with absolute positioning.

### 4.3 Inputs and search
```html
<label class="input input-bordered flex items-center gap-2">
  <span class="sr-only">Search city</span>
  <input class="grow" placeholder="Search city…" />
</label>
```
- Always wrap in `label` or use `for`/`id`. Placeholder text counts as text and must
  reach 4.5:1 against the field background.
- Use `select`, `textarea`, `toggle`, `range`, `checkbox`, `radio` — never raw
  `<div role="slider">` or a styled span.
- Errors use `validator` / `input-error` + a text message with `role="alert"`.

### 4.4 Badges
- `badge-sm` minimum for functional state text. `badge-xs` is allowed only for a
  single glyph or a purely decorative marker, never for words a user must read.
- One badge per state. Do not stack "Up now" + "Live" + a pulsing dot for the same
  fact.
- Status mapping is fixed: primary = good/above, accent = caution/attention,
  ghost = neutral/below, error = hazardous.

### 4.5 Tables
- Use `table table-sm` (or `table-md` on wide screens) inside `overflow-x-auto`.
- Header row: `text-xs uppercase tracking-wider text-base-content/60`.
- Numeric cells: `font-mono tabular-nums`, right-aligned, fixed decimal places.
- Tooltip headers keep the `tooltip` component and a visible `?` affordance.
- Mobile: replace the table with a **definition list** of the same rows, not a
  card-per-cell maze. Each row keeps the same field order.

### 4.6 Tabs and navigation
- One `tabs tabs-box` per nav level. `role="tablist"` is only correct when the tabs
  actually control panels; for route links use `<nav aria-label>` + `aria-current`.
- ≤5 visible top-level destinations. The 12-item astronomy nav must collapse into:
  Overview · Sky Map · Sun · Moon · Planets (menu) · ISS.
- Active state comes from daisyUI (`tab-active` / `aria-current="page"`), not a
  hand-rolled `bg-primary text-white` pair.

### 4.7 Modals, dropdowns, tooltips
- Use `modal`, `dropdown`, `tooltip` primitives with their expected focus behavior.
- Never trap focus manually; never leave a dropdown open after route change.
- Tooltips are supplementary. The same information must exist in text for touch users.

### 4.8 Progress, stats, alerts
- `progress` for a 0–100 score. Pair it with the number in text; the bar alone is not
  the data.
- `stats` for a row of comparable readouts; do not fake stats with a grid of cards.
- `alert alert-warning` / `alert-error` for actionable conditions only. Routine
  information is body text, not an alert.

### 4.9 Loading and empty states
- Loading states are built from daisyUI `skeleton` blocks, written inline at the call
  site and shaped like the content they replace: the same rows, tiles and columns.
  Do not wrap them in a custom skeleton component or a one-size-fits-all shape.
- A card's loading state is drawn in flow, in place of its body, and reserves that
  card's real height at each breakpoint. Never paint a skeleton as an overlay on top
  of content that is still on screen.
- A new location starts from nothing: no data hook may hand the previous location's
  numbers to a card or an alert while the new one loads.
- Content that may not exist owns a fixed slot instead of appearing and pushing the
  page. The advisories band reserves its common footprint from first paint — two
  rows on mobile (178px) and one row from `md:` up (84px) — and keeps that height in
  the loading, unavailable, empty and filled states, so the hero below never moves.
  One advisory is a single centred card (`md:max-w-2xl`), two or more stack on
  mobile and split into two columns from `md:`, with an odd last card centred on its
  own row. A third advisory is the rare case that may grow the band. Its footprint
  is defined once in `WeatherAlerts.tsx`, not at each call site.
- A widget whose request failed **and has no data** renders the error card alone
  (`ErrorRetry` + Retry). Never paint placeholder values (`0°C`, `undefined%`,
  `NaN`) or invent a condition. Stale data that survived a refetch error may stay
  on screen alongside the error banner.
- Never claim "No advisories" when an input request failed: show an
  "Advisories unavailable" alert with a Retry action. When the shared forecast
  request fails, leave the loading state immediately rather than waiting for the
  independent AQI request. Missing optional inputs (e.g. AQI) are named in the
  empty state rather than silently treated as zero.
- A loading state is never shorter than the viewport. Skeletons that under-promise
  (a 300px shell for a 2500px page) make the footer drop back into view when the real
  content lands; give the state a `min-h-[70vh]` floor.
- Empty states: one sentence of cause + one `btn` action. No illustration required.
- Never show `0` or `--` without a label explaining what is missing.
- Network timeouts: the combined forecast is ~80 KB and takes 15–20 s on throttled
  3G; the API client timeout is 25 s so a slow-but-valid response is not aborted.

---

## 5. Layout utilities (allowed)

Allowed because they express page structure, not visual identity:

```
grid  grid-cols-*  col-span-*  flex  flex-col  flex-wrap  items-*  justify-*
gap-*  space-y-*  p-*  px-*  py-*  m-*  mx-auto  max-w-*  min-w-0  w-full
overflow-*  snap-*  shrink-0  hidden  md:block  sm:grid-cols-*  container
```

Rules:
- Page shell: `mx-auto w-full max-w-4xl px-4 py-6`. Do not add a second max-width
  wrapper inside a route.
- Route grid: `grid grid-cols-12 gap-4`; blocks are `col-span-12` unless a real
  two-column comparison exists at `md:`.
- Do not use arbitrary values (`w-[132px]`, `p-[18px]`) for layout unless a chart or
  fixed-format instrument requires it. If a component needs a fixed footprint, it is
  a component concern — define it there once.
- Horizontal scrollers must be real `carousel`/`overflow-x-auto` with `snap-x`,
  a visible edge fade or scrollbar, and `-webkit-overflow-scrolling: touch`.

Forbidden as layout: absolutely positioning major content, negative margins to
compensate for padding, fixed heights on text containers, `h-screen` on mobile.

---

## 6. Typography

Fonts: `DM Sans` (UI), `Georgia` (serif accents), `JetBrains Mono` (data/numerics).
`Outfit` is currently used only for the wordmark; it is not a second UI face.
The three web faces are served from `/fonts/*.woff2` and preloaded in `index.html`.
Do not reintroduce a third-party font stylesheet: the extra stylesheet → font round
trip lands the swap after first paint and shifts text on every route.

| Role | Classes |
|---|---|
| Wordmark | `text-4xl sm:text-5xl font-bold tracking-tight` (h1, once per page) |
| Page title | `text-2xl sm:text-3xl font-semibold tracking-tight` (h2) |
| Section | `text-lg font-semibold` (h3) |
| Card title | `text-base font-semibold` (h3/h4) |
| Body | `text-sm leading-relaxed` (14px) |
| Long-form | `text-base leading-7` (16px) |
| Eyebrow / label | `text-xs font-medium uppercase tracking-wider text-base-content/60` |
| Data value | `font-mono tabular-nums text-sm` → `text-3xl` for the hero number |
| Hint / caption | `text-xs text-base-content/60` |

Rules:
- No more than three type sizes per card.
- No `font-bold` on body copy or labels. Bold is reserved for the primary value.
- Numbers always use `font-mono tabular-nums` when alignment or comparison matters.
- Letter-spacing: `tracking-tight` only on ≥24px headings; `tracking-wider` only on
  uppercase eyebrows.

---

## 7. Spacing, radius, elevation

- Spacing scale: 4 / 8 / 12 / 16 / 24 / 32 / 48. Do not invent 5, 7, 10, 14, 18.
- Card padding: `p-4` mobile, `p-5` from `sm`. Hero: `p-6 sm:p-8`.
- Grid gap: `gap-3` inside a card grid, `gap-4` between route blocks.
- Radius: use theme radius via daisyUI (`rounded-box`, `rounded-field`, or component
  defaults). Do not mix `rounded-lg`, `rounded-xl`, `rounded-2xl` in one view.
- Depth: `--depth: 0`. Use borders and surface steps (`base-200` → `base-300`), not
  shadows. Shadow is allowed only on transient overlays (dropdown, tooltip, modal).

---

## 8. Motion

- Entrance: one page-level fade (`animate-fade-in`), ≤200ms.
- Micro-feedback: color/opacity, 150ms.
- Decorative loops (twinkle, float, orbit, pulsing status dots) are limited to the
  hero starfield and at most one live indicator per screen.
- `prefers-reduced-motion` must preserve state change without positional movement.
  The existing reduced-motion rules are correct; new motion must extend them.
- No animation may run on data the user is reading (counters, charts) unless it is
  under 300ms and non-blocking.

### 8.1 Route loading and switching
- Every route paints its shell and skeleton in the first frame after navigation.
  No route blocks the commit on synchronous compute.
- The astronomy engine runs in a worker, so eclipse, rise/set and distance scans
  never execute on the main thread. The route keeps its hero skeleton until the
  engine returns both data sets, and the worker stays warm for the session.
- Weather cards reserve their own height while loading and swap in place. A location
  change shows skeletons, never the previous location's numbers or alerts.
- A page switch commits on the click and gets one opacity entrance, 180ms, on the
  route content. Astronomy sub-tabs do not animate. No slide, no stagger, and no
  snapshot API standing between the click and the new page.
- The alert row fades in as one group when its contents change; the band reserves
  its two-row mobile / one-row desktop footprint in the loading, unavailable, empty
  and filled states, so the hero below never moves when advisories land. Cards
  clamp their copy to fit; a removed row reflows immediately.
- The sky map reserves its stage while the catalog loads (the same square or 72vh
  frame plus its caption line), so the card does not grow when the catalog lands.
- `prefers-reduced-motion`: positional motion drops to opacity only; the route
  entrance is skipped for an instant swap, and map re-centering uses `setView`
  with `animate: false` instead of `flyTo`.

---

## 9. Data visualization

### 9.1 Charts
- Chart containers follow the card rules. Chart text must be ≥11px and meet contrast.
- Provide an accessible summary (`role="img"` + `aria-label`) with the low/high and
  the trend, as `HourlyForecast` already does.
- Axis labels may be `text-[11px]`; everything else uses the type ramp.
- Tooltips use `bg-base-300`, `border-base-content/10`, `text-base-content`.

### 9.2 Sky map and Leaflet
- Sky/star colors are data encodings, not UI colors. Define them once in a
  `skyPalette` module and read from tokens where possible.
- Leaflet tiles are third-party imagery and are the only exempt visual surface.
  Chrome around the map (controls, popups, legends) still uses daisyUI + tokens.

### 9.3 Chart palette exception
Recharts/SVG need concrete color strings. Keep them in **one** module
(`src/utils/chartPalette.ts`) that resolves CSS custom properties at runtime, e.g.
`getComputedStyle(document.documentElement).getPropertyValue("--color-primary")`.
No component may inline `#38bdf8`, `#a78bfa`, `#fbbf24`, or `rgba(...)` again.

---

## 10. Accessibility floor

- Contrast: 4.5:1 body, 3:1 large text and UI boundaries, 3:1 focus ring.
- Focus: every interactive element shows `outline`/`ring` from the theme; never
  `outline-none` without a replacement.
- Keyboard: route links, tabs, carousels, and the sky map must be reachable and
  operable. Provide `←`/`→` where the UI claims it.
- Headings: one `h1`, one `h2` per route, no skips.
- Landmarks: `header`, `nav`, `main`, `footer`. The current shell already does this —
  keep it.
- Live regions: countdowns and alert changes use `aria-live="polite"`; do not
  announce every tick.
- Images: decorative → `alt=""`; data images (weather/moon icons) → descriptive alt.
- Forms: visible label or `sr-only` label; errors tied with `aria-describedby`.

---

## 11. Page contracts

Each route must satisfy its contract before it is considered done.

### Global shell (`App.tsx`, `Header`, `Footer`, `SearchBox`, `FavoritesBar`)
- Header: wordmark, one-line purpose, ≤2 top-level tabs (Weather / Astronomy).
- Search is the first task on Weather; keep it above the fold and at 4.5:1.
- Favorites and push alerts are secondary: one row, `btn-sm`, no competing primary.
- Footer: one line, `text-xs text-base-content/60` minimum.

### `/` Weather (`WeatherPage`, `CurrentWeather`, `TodayWeather`, `HourlyForecast`, `WeeklyForecast`, `AirQuality`, `WeatherAlerts`, `LocationMap`)
- First screen answers: current temp, condition, location, today's range.
- Hero is one `card` with token surfaces — no raw gradient text, no nested `card`
  components. Stat tiles use the allowed `bg-base-300` inset surface.
- Condition hue comes from the WMO code: the hero gradient, hourly line and weekly
  line share one token family. The icon and description stay the accessible signal.
- One `h2` page title; hero value is the largest element.
- Alerts appear above the forecast only when active; otherwise the band shows the
  "No advisories" line. If the forecast request failed, the band instead shows an
  "Advisories unavailable" alert with Retry — it never claims "No advisories"
  without input data. The band reserves two rows on mobile (178px) and one row from
  `md:` up (84px) in every state so the hero does not jump when advisories land.
  The layout follows the count: one advisory is a centred card capped at
  `max-w-2xl`, two or more stack one-per-row on mobile and split into two columns
  from `md:`, and an odd last card is centred across the row. Cards keep a fixed
  `h-[84px]`; the status word closes the detail line in its own colour rather than
  a badge in a trailing column.
- If the current-weather request fails with no cached data, the hero slot renders
  the error card with Retry only — no placeholder temperature, condition or stat
  values. Because the hourly, today and weekly sections share that same request,
  the Weather page hides them in this state instead of stacking identical error
  cards; one retry restores them. Widgets on separate requests (air quality, the
  map) keep their own status.
- The alert card is a daisyUI `.alert`, which is a grid with auto columns and
  `justify-items: start`. Give it explicit `grid-cols-[auto_minmax(0,1fr)]` and
  `justify-items-stretch`, or `flex-1` on the copy is ignored and the contents stay
  content-wide in the left third of a full-width card.
- 8-tile "today" grid → at most 6 tiles on mobile, 2 columns, `text-xs` labels.
- Hourly and weekly use the same card shell and the same temperature formatting.

### `/compare`
- One aligned comparison `table` with one column per location (max two) and shared
  measure rows: current condition/temperature in the header, then High, Low,
  Humidity, Wind, UV index. Do not render two independent cards.
- Loading uses inline `skeleton` blocks in the same table cells (no `--` while
  loading). Per-location failures show an `alert-error` with Retry and label `--`
  rows with explanatory copy.
- Missing cells show `--` with a caption explaining that the value was not reported.
- Empty state is an `h2` + one sentence + one `btn-primary` back to Weather.

### Astronomy shell (`AstronomyPage`, `AstroHero`, `CelestialNav`)
- Hero states location, local time, and the single "is tonight good?" verdict.
- Nav collapses to 6 items with a Planets `dropdown`; active state is visible.
- No second hero inside a child route.

### `/astronomy/overview`
- Order: verdict → tonight timeline → visible tonight → celestial table → night sky
  (in-card 7-night outlook).
- Remove duplicate score readouts (banner + NightSky card + progress bar).
- Each section has one `h3`; section headers are not uppercase 12px shouting walls.
- 7-night and hourly strips use `carousel` semantics with a visible scroll affordance.

### `/astronomy/upcoming`
- One `h3` section holding the whole calendar; no second card stack.
- Next event leads in its own card, then one card per year.
- Each year card shows the year and event count in its header; months are `h5` subheads.
- Each row: date, event, one-line detail, viewing status and countdown where known.
- Eclipses, seasons, planetary events and meteor peaks share the same row shape.
- One footnote line for local-time and ZHR caveats; no long methodology block.

### `/astronomy/skymap`
- Sky fills the primary area; controls are compact and secondary.
- View toggle uses `join` or `tabs`, not a hand-built segmented control.
- Legend is one row of ≤7 items at `text-xs`; move the long "how to read" copy into
  a `collapse`.
- Selected object panel uses `card` + `card-body`, not a floating div.

### `/astronomy/sun`
- Hero: sunrise/sunset + day length. One arc, one table.
- Twilight rows use the same time format and alignment.

### `/astronomy/moon`
- Hero: phase + illumination + next full moon.
- Calendar cells: ≥12px numerals, ≥11px illumination; 9px mono is banned.
- Moon calendar arrows are `btn btn-ghost btn-sm btn-circle` with labels (already
  correct — keep).

### `/astronomy/:planet`
- Hero: visibility verdict, altitude/azimuth, next event.
- One arc + one event list. No duplicate "above/below" badges in three places.

### `/astronomy/iss`
- Map first, pass list second. Map chrome uses tokens; tiles are exempt.
- Pass rows show time, duration, max elevation, direction — aligned as a table on
  desktop and a definition list on mobile.
- Pass prediction loads the TLE from `wheretheiss.at` (same telemetry host, clean
  JSON) and falls back to CelesTrak, which rate-limits some networks with 403.
  While loading, the pass cards reserve the same box as the loaded summary +
  seven-day list so the telemetry section below does not jump when propagation
  finishes. If both TLE sources fail, the section shows an `alert` error with
  Retry instead of claiming there are no passes.
- Layer toggle is a `dropdown` or `join`, not a stack of pill buttons.

### `/404`
- One `h2`, one sentence, one `btn-primary`, one `btn-ghost`.
- `text-6xl` watermark is decorative; the message is the real content.

---

## 12. Do / Don't

```tsx
// Correct
<div className="card bg-base-200 border border-base-content/10">
  <div className="card-body gap-3 p-4 sm:p-5">
    <h3 className="card-title text-base">Visibility</h3>
    <p className="text-sm text-base-content/70">{note}</p>
    <progress className="progress progress-primary" value={score} max={100} />
  </div>
</div>

// Wrong — raw palette, hand-built card, unreadable meta text
<div className="rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-indigo-950 p-6 shadow-2xl">
  <p className="text-[9px] uppercase tracking-widest text-slate-500">Visibility</p>
  <p className="bg-gradient-to-r from-cyan-300 to-blue-500 bg-clip-text text-transparent">{note}</p>
</div>
```

```tsx
// Correct — semantic status
<span className="badge badge-primary badge-sm">Above horizon</span>

// Wrong — three encodings of one state
<span className="badge badge-xs bg-emerald-500/10 text-emerald-400">
  <span className="h-1 w-1 animate-pulse rounded-full bg-emerald-400" /> Up now
</span>
```

---

## 13. Review checklist

Before merging any UI change:

- [ ] Every control is a daisyUI component (or a documented primitive).
- [ ] Zero raw palette utilities and zero hex values outside theme/palette modules.
- [ ] No nested `card` inside `card`.
- [ ] No functional text below `text-xs`; no functional text below `base-content/60`.
- [ ] One `h1`, one `h2`, no heading skips.
- [ ] One `btn-primary` per screen.
- [ ] Tap targets ≥44px on mobile; icon buttons have `aria-label`.
- [ ] Renders correctly in both `mytheme` and `[data-app-theme="astronomy"]`.
- [ ] `prefers-reduced-motion` path still communicates state.
- [ ] A loading state never paints a skeleton over real content, and a location
      change never shows the previous location's data.
- [ ] Skeletons are daisyUI `skeleton` blocks inlined at the call site, not a custom
      component or a shape that differs from the content it replaces.
- [ ] Astronomy compute runs off the main thread; the page switch has no long task.
- [ ] Conditional rows own a fixed slot; nothing appears by pushing the page down
      (the advisories band reserves two mobile rows / one desktop row in all states).
- [ ] A failed request with no data renders the error card with Retry; it never
      paints placeholder numbers or claims "No advisories"/empty when input failed.
- [ ] `/compare` is one aligned table with loading skeletons, an error alert with
      Retry, explained `--` values and an `h2` empty state.
- [ ] Web fonts are self-hosted and preloaded; `index.html` loads no third-party font
      stylesheet.
- [ ] Every loading state is at least a viewport tall, so the footer never re-enters
      view when the content arrives.
- [ ] Visual check at 390px, 768px, and 1280px: no new low-contrast, nested-card,
      or undersized-text findings.
