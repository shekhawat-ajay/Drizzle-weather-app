import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Layout-shift harness. One file, run unchanged for `before` and `after`.
 *
 * Slow 4G, cache off, 4x CPU on mobile, 390 and 1440 wide. Records every
 * layout-shift entry with the elements that moved, marks the shifts that land
 * after an interaction, and saves a video of each run.
 *
 *   node scripts/layout-shift/run.mjs before http://localhost:4173
 *   node scripts/layout-shift/run.mjs after  http://localhost:4173
 *
 * Optional 3rd/4th args narrow the run while iterating:
 *   ... before http://localhost:4173 weather,astro-overview mobile
 */

const LABEL = process.argv[2] ?? "before";
const BASE = process.argv[3] ?? "http://localhost:4173";
const ROUTE_FILTER = process.argv[4] ? process.argv[4].split(",") : null;
const WIDTH_FILTER = process.argv[5] ? process.argv[5].split(",") : null;

const OUT = join("out", "layout-shift", LABEL);
const VIDEOS = join(OUT, "raw");
mkdirSync(VIDEOS, { recursive: true });

// `:planet` is one component over the same layout; mars stands in for the seven.
const ROUTES = [
  { path: "/", name: "weather", flow: "weather" },
  { path: "/compare", name: "compare" },
  { path: "/astronomy/overview", name: "astro-overview", flow: "tabs" },
  { path: "/astronomy/upcoming", name: "astro-upcoming" },
  { path: "/astronomy/skymap", name: "astro-skymap" },
  { path: "/astronomy/sun", name: "astro-sun" },
  { path: "/astronomy/moon", name: "astro-moon" },
  { path: "/astronomy/iss", name: "astro-iss" },
  { path: "/astronomy/mars", name: "astro-mars" },
  { path: "/no-such-page", name: "not-found" },
];

const WIDTHS = [
  { label: "mobile", width: 390, height: 844, mobile: true, cpu: 4 },
  { label: "desktop", width: 1440, height: 900, mobile: false, cpu: 1 },
];

const OBSERVER = () => {
  window.__shifts = [];
  window.__phase = "load";
  window.__marks = [];

  const name = (node) => {
    if (!node || node.nodeType !== 1) return null;
    const parts = [];
    let el = node;
    let depth = 0;
    while (el && el.nodeType === 1 && depth < 3) {
      const testid = el.getAttribute?.("data-testid");
      const id = el.id ? `#${el.id}` : "";
      const cls = el.classList
        ? [...el.classList].slice(0, 3).map((c) => `.${c}`).join("")
        : "";
      parts.unshift(`${el.tagName.toLowerCase()}${id}${cls}${testid ? `[${testid}]` : ""}`);
      el = el.parentElement;
      depth += 1;
    }
    return parts.join(" > ");
  };

  const box = (rect) =>
    rect
      ? {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        }
      : null;

  const flash = (rect) => {
    if (!rect) return;
    const div = document.createElement("div");
    div.style.cssText = [
      "position:fixed",
      `left:${rect.x}px`,
      `top:${rect.y}px`,
      `width:${rect.width}px`,
      `height:${rect.height}px`,
      "outline:3px solid red",
      "pointer-events:none",
      "z-index:2147483647",
      "transition:outline-color .7s",
    ].join(";");
    document.documentElement.appendChild(div);
    setTimeout(() => {
      div.style.outlineColor = "transparent";
    }, 800);
    setTimeout(() => div.remove(), 1800);
  };

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__shifts.push({
        t: Math.round(entry.startTime),
        value: entry.value,
        phase: window.__phase,
        afterInput: entry.hadRecentInput,
        sources: entry.sources.map((s) => ({
          node: name(s.node),
          interactive: !!(
            s.node?.parentElement?.closest(
              "a,button,input,select,textarea,[role=button],[role=tab]",
            ) ||
            s.node?.closest?.(
              "a,button,input,select,textarea,[role=button],[role=tab]",
            )
          ),
          from: box(s.previousRect),
          to: box(s.currentRect),
        })),
      });
      entry.sources.forEach((s) => flash(s.currentRect));
    }
  }).observe({ type: "layout-shift", buffered: true });
};

const SLOW_4G = {
  offline: false,
  latency: 562.5,
  downloadThroughput: ((1600 * 1024) / 8) * 0.9,
  uploadThroughput: ((750 * 1024) / 8) * 0.9,
};

async function measure(page, width) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", SLOW_4G);
  if (width.cpu > 1) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: width.cpu });
  }
  return cdp;
}

/** The flows users actually run. Each step is timed so a late result is visible. */
async function runFlow(page, flow, log) {
  await page.evaluate(() => {
    window.__phase = "flow";
    window.__marks.push({ at: Math.round(performance.now()), step: "flow-start" });
  });

  const mark = (step) =>
    page.evaluate((s) => {
      window.__marks.push({ at: Math.round(performance.now()), step: s });
    }, step);

  if (flow === "weather") {
    // 1. Change city: the biggest single state change on the page.
    const input = page.getByRole("combobox");
    await input.click({ timeout: 15000 });
    await input.fill("Mumbai");
    const option = page.getByRole("option").first();
    await option.waitFor({ state: "visible", timeout: 30000 });
    await mark("city-pick");
    await option.click();
    await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);

    // 2. Switch units: every number on the page changes width.
    await page
      .getByRole("checkbox", { name: /toggle temperature units/i })
      .check({ timeout: 15000 })
      .catch((e) => log.push(`units toggle: ${e.message.split("\n")[0]}`));
    await page.waitForTimeout(1200);
  }

  if (flow === "tabs") {
    const moonTab = page.getByRole("link", { name: /^moon$/i }).first();
    await mark("tab-click");
    await moonTab.click({ timeout: 20000 }).catch((e) =>
      log.push(`moon tab: ${e.message.split("\n")[0]}`),
    );
    await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);

    const planets = page.locator("nav[aria-label='Astronomy sections'] summary").first();
    if (await planets.count()) {
      await mark("planets-open");
      await planets.click({ timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(1200);
    }

    const weatherTab = page.getByRole("link", { name: /^weather$/i }).first();
    await mark("route-switch");
    await weatherTab.click({ timeout: 10000 }).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
}

/** Chrome's CLS: largest session window of input-free shifts (1s gaps, 5s max). */
function computeCls(shifts) {
  const list = shifts
    .filter((s) => !s.afterInput)
    .sort((a, b) => a.t - b.t);
  let best = 0;
  for (let i = 0; i < list.length; i += 1) {
    let sum = 0;
    let last = list[i].t;
    const start = list[i].t;
    for (let j = i; j < list.length; j += 1) {
      const s = list[j];
      if (s.t - last >= 1000 || s.t - start > 5000) break;
      sum += s.value;
      last = s.t;
    }
    if (sum > best) best = sum;
  }
  return best;
}

const routes = ROUTE_FILTER
  ? ROUTES.filter((r) => ROUTE_FILTER.includes(r.name))
  : ROUTES;
const widths = WIDTH_FILTER
  ? WIDTHS.filter((w) => WIDTH_FILTER.includes(w.label))
  : WIDTHS;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = [];

for (const width of widths) {
  for (const route of routes) {
    const log = [];
    const context = await browser.newContext({
      viewport: { width: width.width, height: width.height },
      isMobile: width.mobile,
      hasTouch: width.mobile,
      deviceScaleFactor: 1,
      recordVideo: {
        dir: VIDEOS,
        size: { width: width.width, height: width.height },
      },
    });
    const page = await context.newPage();
    await page.addInitScript(OBSERVER);
    await measure(page, width);

    const started = Date.now();
    try {
      await page.goto(`${BASE}${route.path}`, {
        waitUntil: "load",
        timeout: 60000,
      });
      await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(3000);

      // A route is measured on load first; the flow is a separate phase.
      const loadShifts = await page.evaluate(() => window.__shifts.slice());

      if (route.flow) await runFlow(page, route.flow, log);

      const all = await page.evaluate(() => ({
        shifts: window.__shifts,
        marks: window.__marks,
      }));

      const settled = await page.evaluate(() => ({
        pageHeight: Math.round(
          document.documentElement.getBoundingClientRect().height,
        ),
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        headings: [...document.querySelectorAll("h1,h2")].length,
      }));

      results.push({
        name: route.name,
        path: route.path,
        width: width.label,
        cls: computeCls(loadShifts),
        flowCls: computeCls(all.shifts),
        loadShiftCount: loadShifts.length,
        flowShiftCount: all.shifts.length,
        interactive: all.shifts.filter((s) =>
          s.sources.some((src) => src.interactive),
        ).length,
        afterInput: all.shifts.filter((s) => s.afterInput).length,
        durationMs: Date.now() - started,
        marks: all.marks,
        shifts: all.shifts,
        log,
        ...settled,
      });
    } catch (error) {
      results.push({
        name: route.name,
        path: route.path,
        width: width.label,
        error: String(error).split("\n")[0],
        log,
      });
    }

    const video = page.video();
    await context.close();
    const dest = join(VIDEOS, `${route.name}-${width.label}.webm`);
    try {
      await video.saveAs(dest);
      await video.delete();
    } catch (error) {
      results.at(-1).log.push(`video: ${String(error).split("\n")[0]}`);
    }
    process.stdout.write(
      `${LABEL} ${width.label.padEnd(7)} ${route.name.padEnd(15)} cls=${results.at(-1).cls?.toFixed(4) ?? "err"}\n`,
    );
  }
}

await browser.close();
writeFileSync(join(OUT, "shifts.json"), JSON.stringify(results, null, 1));

// ── Report: what moved, by page, sorted worst first ────────────────────────
const fmt = (n) => (typeof n === "number" ? n.toFixed(4) : "—");
const rows = [...results].sort((a, b) => (b.cls ?? 0) - (a.cls ?? 0));
const table = rows
  .map(
    (r) =>
      `| \`${r.path}\` | ${r.width} | ${fmt(r.cls)} | ${r.loadShiftCount ?? 0} | ${r.interactive ?? 0} | ${r.afterInput ?? 0} | ${r.overflowX === undefined ? "—" : r.overflowX ? "yes" : "no"} |`,
  )
  .join("\n");

const detail = results
  .filter((r) => (r.shifts ?? []).length)
  .flatMap((r) =>
    r.shifts
      .filter((s) => !s.afterInput)
      .map(
        (s) =>
          `| \`${r.path}\` | ${r.width} | ${s.phase} | ${s.t}ms | ${s.value.toFixed(4)} | ${s.sources.map((src) => `\`${src.node}\` ${src.from ? `${src.from.y}→${src.to?.y}px` : ""}`).join("<br>")} |`,
      ),
  )
  .join("\n");

const report = `# Layout shift — ${LABEL}

Slow 4G (562.5ms latency, 1.6Mbps down), cache disabled${widths.some((w) => w.cpu > 1) ? ", CPU 4x on mobile" : ""}.
CLS = largest session window of input-free shifts.

## Per page

| Page | Width | CLS | Shifts | Moved an interactive | After input | Horizontal overflow |
| --- | --- | --- | --- | --- | --- | --- |
${table}

## Every input-free shift

| Page | Width | Phase | At | Score | Element, y before → after |
| --- | --- | --- | --- | --- | --- |
${detail || "| — | — | — | — | — | none recorded |"}

Videos: \`${VIDEOS}\`
`;

writeFileSync(join(OUT, "report.md"), report);
console.log(`\n${LABEL}: ${results.length} runs → ${join(OUT, "report.md")}`);
