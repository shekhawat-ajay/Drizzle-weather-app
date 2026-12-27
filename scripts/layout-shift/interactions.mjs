import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Interaction layout-shift harness. Run unchanged for before and after.
 *
 * Every flow runs in a fresh context with cache disabled, Slow 4G, 4x CPU on
 * mobile, at 390 and 1440 wide, records a video, and logs every layout-shift
 * entry (input-free and after-input) with the step that caused it. Red boxes
 * flash on shifted elements so the video shows the jump.
 *
 *   node scripts/layout-shift/interactions.mjs before http://localhost:4173
 *   node scripts/layout-shift/interactions.mjs after  http://localhost:4173
 *
 * Optional 3rd/4th args narrow the run while iterating:
 *   ... before http://localhost:4173 flow-weather,flow-astro-moon mobile
 */

const LABEL = process.argv[2] ?? "interactions";
const BASE = process.argv[3] ?? "http://localhost:4173";
const FLOW_FILTER = process.argv[4] ? process.argv[4].split(",") : null;
const WIDTH_FILTER = process.argv[5] ? process.argv[5].split(",") : null;

const OUT = join("out", "layout-shift", LABEL);
const VIDEOS = join(OUT, "raw");
mkdirSync(VIDEOS, { recursive: true });

const FAVS = [
  {
    id: 1273294,
    name: "Delhi",
    latitude: 28.6139,
    longitude: 77.209,
    country: "India",
    admin1: "Delhi",
    timezone: "Asia/Kolkata",
  },
  {
    id: 1275339,
    name: "Mumbai",
    latitude: 19.076,
    longitude: 72.8777,
    country: "India",
    admin1: "Maharashtra",
    timezone: "Asia/Kolkata",
  },
];

const WIDTHS = [
  { label: "mobile", width: 390, height: 844, mobile: true, cpu: 4 },
  { label: "desktop", width: 1440, height: 900, mobile: false, cpu: 1 },
];

const SLOW_4G = {
  offline: false,
  latency: 562.5,
  downloadThroughput: ((1600 * 1024) / 8) * 0.9,
  uploadThroughput: ((750 * 1024) / 8) * 0.9,
};

const OBSERVER = () => {
  window.__shifts = [];
  window.__marks = [{ at: 0, step: "load" }];
  window.__phase = "load";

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
        value: Number(entry.value.toFixed(6)),
        phase: window.__phase,
        afterInput: entry.hadRecentInput,
        sources: entry.sources.map((s) => ({
          node: name(s.node),
          text: (s.node?.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40),
          interactive: !!(
            s.node?.parentElement?.closest(
              "a,button,input,select,textarea,[role=button],[role=tab],summary",
            ) ||
            s.node?.closest?.(
              "a,button,input,select,textarea,[role=button],[role=tab],summary",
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

async function measure(page, width) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", SLOW_4G);
  if (width.cpu > 1) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: width.cpu });
  }
  return cdp;
}

/**
 * Runs one interaction step and waits so any resulting shift lands inside this
 * step instead of bleeding into the next one.
 */
async function step(page, marks, name, action, wait = 500) {
  const at = await page.evaluate((n) => {
    window.__phase = "flow";
    window.__step = n;
    const t = Math.round(performance.now());
    window.__marks.push({ at: t, step: n });
    return t;
  }, name);
  marks.push({ at, step: name });
  try {
    await action();
  } catch (error) {
    marks.push({ at: -1, step: `${name}:error`, error: String(error).split("\n")[0] });
  }
  await page.waitForTimeout(wait);
}

const settle = async (page, ms = 600) => {
  await page.waitForLoadState("networkidle", { timeout: 35000 }).catch(() => {});
  await page.waitForTimeout(ms);
};

async function markLoaded(page) {
  await settle(page, 3000);
  await page.evaluate(() => {
    window.__phase = "flow";
    window.__marks.push({ at: Math.round(performance.now()), step: "ready" });
  });
}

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

function assignStep(marks, t) {
  let current = "load";
  for (const mark of marks) {
    if (mark.at >= 0 && mark.at <= t && !mark.step.endsWith(":error")) {
      if (mark.step !== "ready") current = mark.step;
      else current = "ready";
    }
  }
  return current;
}

const FLOWS = [
  {
    id: "flow-weather",
    path: "/",
    permissions: ["notifications"],
    async run(page, ctx, marks) {
      await page.locator('input[aria-label="Search city"]').waitFor({ timeout: 45000 });
      await page.locator(".hero-sky h2").waitFor({ timeout: 45000 }).catch(() => {});
      await markLoaded(page);

      const input = page.locator('input[aria-label="Search city"]');
      await step(page, marks, "search-open", () => input.click(), 300);
      await step(
        page,
        marks,
        "search-type",
        async () => {
          await input.fill("Mumbai");
          await page.getByRole("option").first().waitFor({ state: "visible", timeout: 30000 });
        },
        250,
      );
      await step(
        page,
        marks,
        "city-pick",
        async () => {
          await page.getByRole("option").first().click();
        },
        0,
      );
      await settle(page, 3000);
      await step(
        page,
        marks,
        "units-toggle",
        () => page.getByRole("checkbox", { name: /toggle temperature units/i }).check({ force: true }),
        1200,
      );
      await step(
        page,
        marks,
        "push-alerts",
        () => page.getByRole("button", { name: /Enable alerts|Alerts on/i }).click(),
        1000,
      );
      await step(
        page,
        marks,
        "favorite-add",
        () => page.locator('button[aria-label="Add to favorites"]').click(),
        1000,
      );
      await step(
        page,
        marks,
        "favorite-remove",
        () => page.getByRole("button", { name: /^Remove / }).first().click(),
        1000,
      );
      await step(
        page,
        marks,
        "map-menu-open",
        () => page.getByRole("button", { name: /^Street$/ }).first().click(),
        400,
      );
      await step(
        page,
        marks,
        "map-menu-select",
        () => page.getByRole("button", { name: /^Dark$/ }).first().click(),
        900,
      );
    },
  },
  {
    id: "flow-compare",
    path: "/compare?ids=1273294,1275339",
    seedFavs: true,
    async run(page, ctx, marks) {
      await page.locator("main table").waitFor({ timeout: 45000 });
      await settle(page, 2500);
      await marks.push({ at: await page.evaluate(() => Math.round(performance.now())), step: "ready" });
      await step(
        page,
        marks,
        "units-toggle",
        () => page.getByRole("checkbox", { name: /toggle temperature units/i }).check({ force: true }),
        1000,
      );
      await step(
        page,
        marks,
        "units-toggle-back",
        () => page.getByRole("checkbox", { name: /toggle temperature units/i }).uncheck({ force: true }),
        1000,
      );
    },
  },
  {
    id: "flow-compare-error",
    path: "/compare?ids=1273294,1275339",
    seedFavs: true,
    errorRoute: true,
    async run(page, ctx, marks) {
      await page.locator("main h2").waitFor({ timeout: 45000 });
      await settle(page, 3000);
      await step(
        page,
        marks,
        "retry",
        () => page.getByRole("button", { name: /^Retry$/ }).first().click(),
        2000,
      );
    },
  },
  {
    id: "flow-weather-error",
    path: "/",
    errorRoute: true,
    async run(page, ctx, marks) {
      await page.locator("main").waitFor({ timeout: 45000 });
      await page.locator('[role="alert"]').first().waitFor({ timeout: 45000 }).catch(() => {});
      await settle(page, 3000);
      await step(
        page,
        marks,
        "retry",
        () => page.locator('main button:has-text("Retry")').first().click(),
        2000,
      );
    },
  },
  {
    id: "flow-astro-overview",
    path: "/astronomy/overview",
    async run(page, ctx, marks) {
      await page.locator("#astronomy-heading").waitFor({ timeout: 60000 });
      await markLoaded(page);

      const planets = page.locator('nav[aria-label="Astronomy sections"] summary').first();
      await step(page, marks, "planets-open", () => planets.click(), 500);
      await step(
        page,
        marks,
        "planet-select",
        () => page.locator("#planets-menu a").filter({ hasText: "Mercury" }).click(),
        0,
      );
      await settle(page, 1800);
      await step(
        page,
        marks,
        "moon-tab",
        () => page.locator('nav[aria-label="Astronomy sections"] a').filter({ hasText: /^Moon$/ }).click(),
        0,
      );
      await settle(page, 1800);
      await step(
        page,
        marks,
        "weather-route",
        () => page.locator('nav[aria-label="Primary"] a').filter({ hasText: "Weather" }).click(),
        0,
      );
      await page.locator(".hero-sky h2").waitFor({ timeout: 60000 }).catch(() => {});
      await settle(page, 2500);
      await step(
        page,
        marks,
        "astronomy-route-back",
        () => page.locator('nav[aria-label="Primary"] a').filter({ hasText: "Astronomy" }).click(),
        0,
      );
      await page.locator("#astronomy-heading").waitFor({ timeout: 60000 }).catch(() => {});
      await settle(page, 1200);
    },
  },
  {
    id: "flow-astro-moon",
    path: "/astronomy/moon",
    async run(page, ctx, marks) {
      await page.locator('section[aria-label="Moon"]').waitFor({ timeout: 60000 });
      await markLoaded(page);
      await step(
        page,
        marks,
        "moon-next",
        () => page.getByRole("button", { name: "Next month" }).click(),
        600,
      );
      await step(
        page,
        marks,
        "moon-next-2",
        () => page.getByRole("button", { name: "Next month" }).click(),
        600,
      );
      await step(
        page,
        marks,
        "moon-today",
        () => page.getByRole("button", { name: "Today", exact: true }).click(),
        600,
      );
      await step(
        page,
        marks,
        "moon-info",
        () => page.locator('button[aria-label="Info about Next perigee"]').click(),
        400,
      );
    },
  },
  {
    id: "flow-astro-skymap",
    path: "/astronomy/skymap",
    async run(page, ctx, marks) {
      await page.locator('input[aria-label="Search the sky catalog"]').waitFor({ timeout: 60000 });
      await page.locator("main canvas").first().waitFor({ timeout: 60000 });
      await markLoaded(page);

      const search = page.locator('input[aria-label="Search the sky catalog"]');
      await step(
        page,
        marks,
        "sky-search-type",
        () => search.fill("Vega"),
        400,
      );
      await step(
        page,
        marks,
        "sky-search-select",
        () => page.locator("#sky-search-results [role='option']").first().click(),
        600,
      );
      await step(
        page,
        marks,
        "sky-card-close",
        () => page.locator('button[aria-label="Close object details"]').click(),
        400,
      );
      await step(
        page,
        marks,
        "layer-toggle",
        () => page.getByRole("button", { name: /^Grid$/ }).click(),
        400,
      );
      await step(
        page,
        marks,
        "play",
        () => page.getByRole("button", { name: /^Play$/ }).click(),
        2200,
      );
      await step(
        page,
        marks,
        "pause",
        () => page.getByRole("button", { name: /^Pause$/ }).click(),
        400,
      );
      await step(
        page,
        marks,
        "time-slider",
        async () => {
          const slider = page.locator('input[aria-label="Time travel"]');
          await slider.focus();
          for (let i = 0; i < 12; i += 1) await slider.press("ArrowRight");
        },
        600,
      );
      await step(
        page,
        marks,
        "time-reset",
        () => page.getByRole("button", { name: /^Now$/ }).click(),
        400,
      );
      await step(
        page,
        marks,
        "view-toggle",
        async () => {
          const topDown = page.getByRole("button", { name: /Top-down/ });
          const immersive = page.getByRole("button", { name: /Point at sky/ });
          const topDownPressed = (await topDown.getAttribute("aria-pressed")) === "true";
          await (topDownPressed ? immersive : topDown).click();
        },
        900,
      );
      await step(
        page,
        marks,
        "view-toggle-back",
        async () => {
          const topDown = page.getByRole("button", { name: /Top-down/ });
          const immersive = page.getByRole("button", { name: /Point at sky/ });
          const topDownPressed = (await topDown.getAttribute("aria-pressed")) === "true";
          await (topDownPressed ? immersive : topDown).click();
        },
        900,
      );
      await step(
        page,
        marks,
        "night-mode",
        () => page.getByRole("button", { name: /Night mode/ }).click(),
        400,
      );
      await step(
        page,
        marks,
        "fullscreen-enter",
        () => page.getByRole("button", { name: /Enter full screen/ }).click(),
        700,
      );
      await page.keyboard.press("Escape").catch(() => {});
      await step(
        page,
        marks,
        "fullscreen-exit",
        async () => {
          const exitBtn = page.getByRole("button", { name: /Exit full screen/ });
          if (await exitBtn.count()) await exitBtn.first().click().catch(() => {});
        },
        700,
      );
    },
  },
  {
    id: "flow-astro-iss",
    path: "/astronomy/iss",
    async run(page, ctx, marks) {
      await page.locator(".leaflet-container").waitFor({ timeout: 60000 });
      await page.locator("section[aria-label='ISS passes']").waitFor({ timeout: 60000 }).catch(() => {});
      await markLoaded(page);
      await step(
        page,
        marks,
        "tile-open",
        () => page.getByRole("button", { name: /^Street$/ }).first().click(),
        400,
      );
      await step(
        page,
        marks,
        "tile-select",
        () => page.getByRole("button", { name: /^Dark$/ }).first().click(),
        1000,
      );
      await step(
        page,
        marks,
        "telemetry-refresh",
        () => page.waitForTimeout(6500),
        300,
      );
    },
  },
  {
    id: "flow-sun-tick",
    path: "/astronomy/sun",
    clock: true,
    async run(page, ctx, marks) {
      await page.locator('section[aria-label="Sun"]').waitFor({ timeout: 60000 });
      await markLoaded(page);
      for (let i = 1; i <= 3; i += 1) {
        await step(
          page,
          marks,
          `tick-${i}`,
          () => page.clock.fastForward(30_500),
          350,
        );
      }
    },
  },
  {
    id: "flow-upcoming-tick",
    path: "/astronomy/upcoming",
    clock: true,
    async run(page, ctx, marks) {
      await page.locator('section[aria-label="Celestial calendar"]').waitFor({ timeout: 60000 });
      await markLoaded(page);
      for (let i = 1; i <= 2; i += 1) {
        await step(
          page,
          marks,
          `tick-${i}`,
          () => page.clock.fastForward(30_500),
          350,
        );
      }
    },
  },
];

const flows = FLOW_FILTER ? FLOWS.filter((flow) => FLOW_FILTER.includes(flow.id)) : FLOWS;
const widths = WIDTH_FILTER ? WIDTHS.filter((width) => WIDTH_FILTER.includes(width.label)) : WIDTHS;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = [];

for (const width of widths) {
  for (const flow of flows) {
    const log = [];
    const marks = [];
    const context = await browser.newContext({
      viewport: { width: width.width, height: width.height },
      isMobile: width.mobile,
      hasTouch: width.mobile,
      deviceScaleFactor: 1,
      reducedMotion: "no-preference",
      recordVideo: {
        dir: VIDEOS,
        size: { width: width.width, height: width.height },
      },
    });
    if (flow.permissions) {
      await context.grantPermissions(flow.permissions, { origin: BASE }).catch(() => {});
    }
    if (flow.seedFavs) {
      await context.addInitScript((favs) => {
        localStorage.setItem("drizzle-favorites", JSON.stringify(favs));
      }, FAVS);
    }
    const page = await context.newPage();
    if (flow.clock) {
      await page.clock.install({ time: new Date() });
    }
    await page.addInitScript(OBSERVER);
    if (flow.errorRoute) {
      await page.route("**/forecast?**", (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: true, reason: "simulated" }),
        }),
      );
    }
    await measure(page, width);

    const started = Date.now();
    try {
      await page.goto(`${BASE}${flow.path}`, {
        waitUntil: "load",
        timeout: 90000,
      });
      await flow.run(page, context, marks);

      const all = await page.evaluate(() => ({
        shifts: window.__shifts,
        marks: window.__marks,
      }));
      const settled = await page.evaluate(() => ({
        pageHeight: Math.round(document.documentElement.getBoundingClientRect().height),
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        text: document.querySelector("main")?.textContent.trim().replace(/\s+/g, " ").slice(0, 200) ?? "",
      }));
      const mergedMarks = all.marks.length > 1 ? all.marks : [{ at: 0, step: "load" }, ...marks];
      const shifts = all.shifts.map((shift) => ({
        ...shift,
        step: assignStep(mergedMarks, shift.t),
      }));
      const readyAt = mergedMarks.find((mark) => mark.step === "ready")?.at ?? null;
      const loadShifts = readyAt === null ? shifts : shifts.filter((s) => s.t < readyAt);

      results.push({
        id: flow.id,
        path: flow.path,
        width: width.label,
        loadCls: computeCls(loadShifts),
        flowCls: computeCls(shifts),
        shiftCount: shifts.length,
        inputFree: shifts.filter((s) => !s.afterInput).length,
        afterInput: shifts.filter((s) => s.afterInput).length,
        interactive: shifts.filter((s) => s.sources.some((src) => src.interactive)).length,
        durationMs: Date.now() - started,
        marks: mergedMarks,
        shifts,
        log,
        ...settled,
      });
    } catch (error) {
      results.push({
        id: flow.id,
        path: flow.path,
        width: width.label,
        error: String(error).split("\n")[0],
        marks,
        log,
      });
    }

    const video = page.video();
    await context.close();
    const dest = join(VIDEOS, `${flow.id}-${width.label}.webm`);
    try {
      await video.saveAs(dest);
      await video.delete();
    } catch (error) {
      results.at(-1).log.push(`video: ${String(error).split("\n")[0]}`);
    }
    writeFileSync(join(OUT, "interactions.json"), JSON.stringify(results, null, 1));
    const last = results.at(-1);
    process.stdout.write(
      `${LABEL} ${width.label.padEnd(7)} ${flow.id.padEnd(24)} shifts=${last.shiftCount ?? "err"} inputFree=${last.inputFree ?? "-"} afterInput=${last.afterInput ?? "-"}\n`,
    );
  }
}

await browser.close();
writeFileSync(join(OUT, "interactions.json"), JSON.stringify(results, null, 1));

const fmt = (n) => (typeof n === "number" ? n.toFixed(4) : "-");
const table = results
  .map(
    (r) =>
      `| \`${r.id}\` | ${r.width} | ${fmt(r.loadCls)} | ${fmt(r.flowCls)} | ${r.shiftCount ?? 0} | ${r.inputFree ?? 0} | ${r.afterInput ?? 0} | ${r.interactive ?? 0} | ${r.overflowX === undefined ? "-" : r.overflowX ? "yes" : "no"} |`,
  )
  .join("\n");
const detail = results
  .filter((r) => (r.shifts ?? []).length)
  .flatMap((r) =>
    r.shifts.map((s) => {
      const src = s.sources
        .map(
          (source) =>
            `\`${source.node}\`${source.text ? ` "${source.text}"` : ""} ${source.from ? `${source.from.x},${source.from.y} ${source.from.w}x${source.from.h} → ${source.to?.x},${source.to?.y} ${source.to?.w}x${source.to?.h}` : ""}`,
        )
        .join("<br>");
      return `| \`${r.id}\` | ${r.width} | ${s.step} | ${s.t}ms | ${s.value.toFixed(4)} | ${s.afterInput ? "yes" : "no"} | ${src} |`;
    }),
  )
  .join("\n");
const report = `# Interaction layout shift — ${LABEL}

Slow 4G (562.5ms latency, 1.6Mbps down), cache disabled${widths.some((w) => w.cpu > 1) ? ", CPU 4x on mobile" : ""}.
Every shift entry is listed, including those with \`hadRecentInput\`. Red flash boxes in the videos mark the shifted elements.

## Per flow

| Flow | Width | Load CLS | Flow CLS (input-free) | Shifts | Input-free | After input | Moved an interactive | Horizontal overflow |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${table}

## Every shift

| Flow | Width | Step | At | Score | After input | Element, from → to |
| --- | --- | --- | --- | --- | --- | --- |
${detail || "| - | - | - | - | - | - | none recorded |"}

Videos: \`${VIDEOS}\`
`;

writeFileSync(join(OUT, "interactions.md"), report);
console.log(`\n${LABEL}: ${results.length} flows → ${join(OUT, "interactions.md")}`);
