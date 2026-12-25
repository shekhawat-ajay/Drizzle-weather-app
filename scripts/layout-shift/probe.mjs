import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";

/**
 * Geometry probe for the layout-shift fixes.
 *   node scripts/layout-shift/probe.mjs
 */

const BASE = "http://localhost:4173";
const SLOW_4G = {
  offline: false,
  latency: 562.5,
  downloadThroughput: ((1600 * 1024) / 8) * 0.9,
  uploadThroughput: ((750 * 1024) / 8) * 0.9,
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
const out = {};

async function open(width, height, mobile) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", SLOW_4G);
  if (mobile) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => {
    window.__shifts = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        window.__shifts.push({
          t: Math.round(e.startTime),
          v: Number(e.value.toFixed(4)),
          input: e.hadRecentInput,
        });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  return { context, page };
}

/** Sample a rect every 150ms until it has been stable for `stable` samples. */
async function watch(
  page,
  fn,
  { every = 150, stable = 6, max = 200, ready = () => true } = {},
) {
  const samples = [];
  let last = null;
  let same = 0;
  for (let i = 0; i < max; i += 1) {
    const value = await page.evaluate(fn);
    if (!ready(value)) {
      await page.waitForTimeout(every);
      continue;
    }
    if (last && JSON.stringify(value) === JSON.stringify(last)) same += 1;
    else same = 0;
    if (same === 0) samples.push({ at: i * every, value });
    last = value;
    if (same >= stable) break;
    await page.waitForTimeout(every);
  }
  return samples;
}

// ── Weather: the advisories rail must not move the hero ────────────────────
{
  const { context, page } = await open(390, 844, true);
  await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 60000 });

  const samples = await watch(page, () => {
    const rail = document.querySelector('section[aria-label="Weather advisories"]');
    const hero = document.querySelector(".hero-sky");
    const h = hero?.getBoundingClientRect();
    return {
      rail: rail?.getBoundingClientRect().height ?? null,
      heroTop: h ? Math.round(h.top) : null,
      heroH: h ? Math.round(h.height) : null,
      cards: rail?.querySelectorAll(".alert").length ?? 0,
      busy: rail?.getAttribute("aria-busy") ?? null,
      pageH: Math.round(document.documentElement.getBoundingClientRect().height),
    };
  }, { ready: (v) => v.heroTop !== null && v.rail !== null });

  out.weather390 = {
    samples,
    shifts: await page.evaluate(() => window.__shifts.filter((s) => !s.input)),
    overflowX: await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
    rail: await page.evaluate(() => {
      const rail = document.querySelector('section[aria-label="Weather advisories"]');
      if (!rail) return null;
      const scroller = rail.firstElementChild;
      const cards = [...rail.querySelectorAll(".alert")];
      return {
        height: Math.round(rail.getBoundingClientRect().height),
        scroller: scroller
          ? {
              clientWidth: scroller.clientWidth,
              scrollWidth: scroller.scrollWidth,
              clientHeight: scroller.clientHeight,
              scrollHeight: scroller.scrollHeight,
            }
          : null,
        cards: cards.map((card) => {
          const text = card.querySelector("p.line-clamp-1");
          const detail = card.querySelector("p.line-clamp-1.text-xs");
          return {
            w: Math.round(card.getBoundingClientRect().width),
            h: Math.round(card.getBoundingClientRect().height),
            overflowsY: card.scrollHeight > card.clientHeight + 1,
            headlineClipped: text ? text.scrollHeight > text.clientHeight + 1 : null,
            detailClipped: detail ? detail.scrollHeight > detail.clientHeight + 1 : null,
          };
        }),
      };
    }),
    fonts: await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((e) => /\/fonts\/|gstatic|googleapis/.test(e.name))
        .map((e) => ({
          name: e.name.split("/").pop(),
          start: Math.round(e.startTime),
          end: Math.round(e.responseEnd),
          size: e.transferSize,
        })),
    ),
    paints: await page.evaluate(() =>
      performance.getEntriesByType("paint").map((p) => ({
        name: p.name,
        ms: Math.round(p.startTime),
      })),
    ),
    fontsReady: await page.evaluate(() =>
      document.fonts.ready.then(() => Math.round(performance.now())),
    ),
  };

  await page.screenshot({ path: "out/layout-shift/frames/rail-390.png", fullPage: false });
  await context.close();
}

// ── Sky map: the card must not grow when the catalog lands ──────────────────
{
  const { context, page } = await open(1440, 900, false);
  await page.goto(`${BASE}/astronomy/skymap`, { waitUntil: "load", timeout: 60000 });

  const samples = await watch(
    page,
    () => {
      const card = document.querySelector(".sky-fullscreen")?.closest(".card");
      const stage = document.querySelector(".sky-fullscreen");
      const status = document.querySelector("header")?.parentElement?.innerText;
      return {
        cardH: card ? Math.round(card.getBoundingClientRect().height) : null,
        stageH: stage ? Math.round(stage.getBoundingClientRect().height) : null,
        canvas: document.querySelectorAll("canvas").length,
        loading: /Loading catalog/.test(document.body.innerText),
        pageH: Math.round(document.documentElement.getBoundingClientRect().height),
      };
    },
    { every: 250, stable: 8, max: 200, ready: (v) => v.cardH !== null },
  );

  out.skymap1440 = {
    samples,
    shifts: await page.evaluate(() => window.__shifts.filter((s) => !s.input)),
  };
  await page.screenshot({ path: "out/layout-shift/frames/skymap-1440.png", fullPage: false });
  await context.close();
}

await browser.close();
writeFileSync("out/layout-shift/probe.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
