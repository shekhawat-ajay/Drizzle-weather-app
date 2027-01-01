// Sky map browser performance harness (Phase 1 deliverable).
//
// Builds nothing: run `npm run build` first, then `npm run perf:skymap`.
// Starts Vite preview on a local port, opens Chrome at a phone viewport with
// 4x CPU throttling, and records:
//   - navigation / catalog-ready timings
//   - local asset and sky-catalog transfer sizes
//   - rAF frame-time percentiles while dragging and while time-play runs,
//     for both the immersive (default on phones) and top-down views.
//
// External APIs are blocked so runs are deterministic and local-only.

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { chromium } from "playwright-core";

let PORT = Number(process.env.PERF_PORT || 0);
let BASE = "";
const OUT_DIR = process.env.PERF_OUT || join("out", "perf");
const CPU_THROTTLE = Number(process.env.PERF_CPU || 4);
const VIEWPORT = { width: 390, height: 844 };

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function stopServer(server) {
  if (!server || server.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    server.kill("SIGTERM");
  }
}

const DELHI = {
  id: 1273294,
  name: "New Delhi",
  latitude: 28.6139,
  longitude: 77.209,
  admin1: "Delhi",
  country: "India",
  countryCode: "IN",
  timezone: "Asia/Kolkata",
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not ready yet
    }
    await sleep(150);
  }
  throw new Error(`Preview server did not start at ${url}`);
}

function quantile(sorted, q) {
  if (sorted.length === 0) return null;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1];
  if (next === undefined) return sorted[base];
  return sorted[base] + (next - sorted[base]) * rest;
}

function summarizeFrames(frames) {
  const usable = frames.filter((n) => Number.isFinite(n) && n > 0);
  if (usable.length === 0) {
    return { count: 0, p50: null, p95: null, max: null, mean: null, fps: null };
  }
  const sorted = [...usable].sort((a, b) => a - b);
  const mean = usable.reduce((sum, n) => sum + n, 0) / usable.length;
  return {
    count: usable.length,
    p50: +quantile(sorted, 0.5).toFixed(2),
    p95: +quantile(sorted, 0.95).toFixed(2),
    max: +sorted[sorted.length - 1].toFixed(2),
    mean: +mean.toFixed(2),
    fps: +(1000 / mean).toFixed(1),
  };
}

async function startFrameSampler(page) {
  await page.evaluate(() => {
    if (window.__perfStop) window.__perfStop();
    const samples = [];
    let last = performance.now();
    let raf = 0;
    window.__perfFrames = samples;
    const loop = (time) => {
      samples.push(time - last);
      last = time;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    window.__perfStop = () => {
      cancelAnimationFrame(raf);
      window.__perfStop = null;
      return samples.slice(1);
    };
  });
}

async function stopFrameSampler(page) {
  const frames = await page.evaluate(() => {
    if (window.__perfStop) window.__perfStop();
    return window.__perfFrames ? [...window.__perfFrames].slice(1) : [];
  });
  return summarizeFrames(frames);
}

async function dragMap(cdp, rect, durationMs = 1800) {
  const cx = Math.round(rect.x + rect.width / 2);
  const cy = Math.round(rect.y + rect.height / 2);
  const touch = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1, radiusX: 2, radiusY: 2, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: touch(cx, cy),
  });
  const steps = Math.round(durationMs / 16);
  for (let i = 1; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const x = cx + Math.sin(angle) * 55;
    const y = cy + Math.cos(angle) * 55;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: touch(x, y),
    });
    await sleep(16);
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

async function measureView(page, cdp, label) {
  const role = label === "immersive" ? "application" : "img";
  const locator = page.locator(`[role="${role}"]`).first();
  await locator.waitFor({ state: "visible", timeout: 30_000 });
  await locator.scrollIntoViewIfNeeded();
  await sleep(400);
  const rect = await locator.boundingBox();
  if (!rect) throw new Error(`${label}: no bounding box`);

  // Idle baseline.
  await startFrameSampler(page);
  await sleep(1200);
  const idle = await stopFrameSampler(page);

  // Drag: continuous touch movement around the map centre.
  await startFrameSampler(page);
  const dragStarted = Date.now();
  await dragMap(cdp, rect, 1800);
  const dragWallMs = Date.now() - dragStarted;
  const drag = await stopFrameSampler(page);
  await sleep(200);

  // Time play: 15-minute ticks every 250 ms recompute the whole sky.
  const playButton = page.getByRole("button", { name: /^Play$/ }).first();
  await playButton.click();
  await startFrameSampler(page);
  const playStarted = Date.now();
  await sleep(3600);
  const playWallMs = Date.now() - playStarted;
  const play = await stopFrameSampler(page);
  await page.getByRole("button", { name: /^Pause$/ }).first().click();
  await page.getByRole("button", { name: /^Now$/ }).first().click();
  await sleep(300);

  return {
    view: label,
    idle,
    drag: { ...drag, wallMs: dragWallMs, targetMs: 1800 },
    timePlay: { ...play, wallMs: playWallMs, targetMs: 3600 },
  };
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  if (!PORT) PORT = await getFreePort();
  BASE = `http://127.0.0.1:${PORT}`;
  const server = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"],
    { stdio: "ignore" },
  );

  let browser;
  try {
    await waitForServer(BASE);
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({
      viewport: VIEWPORT,
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      reducedMotion: "no-preference",
    });
    await context.addInitScript((location) => {
      localStorage.setItem("drizzle-location", JSON.stringify(location));
    }, DELHI);

    const page = await context.newPage();
    const consoleErrors = [];
    let blockedRequests = 0;
    page.on("console", (msg) => {
      // Blocked external API calls are expected and surface as net::ERR_FAILED.
      if (msg.type() === "error" && !msg.text().includes("net::ERR_FAILED")) {
        consoleErrors.push(msg.text().slice(0, 200));
      }
    });
    page.on("pageerror", (err) => consoleErrors.push(String(err).slice(0, 200)));

    // Block external APIs so throttling measures the app, not the network.
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(BASE) || url.startsWith("data:") || url.startsWith("blob:")) {
        return route.continue();
      }
      blockedRequests += 1;
      return route.abort();
    });

    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_THROTTLE });

    const started = Date.now();
    await page.goto(`${BASE}/astronomy/skymap`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await page.waitForSelector('section[aria-label="Sky display controls"]', {
      timeout: 60_000,
    });
    // Wait for the full catalog (5,998 stars) to be projected onto the map.
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[role="img"],[role="application"]');
        return Boolean(el && /5,?998 stars/.test(el.getAttribute("aria-label") || ""));
      },
      { timeout: 60_000 },
    );
    const catalogReadyMs = Date.now() - started;
    await sleep(800);

    const loadMetrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const paint = performance.getEntriesByType("paint");
      const fcp = paint.find((entry) => entry.name === "first-contentful-paint");
      const resources = performance.getEntriesByType("resource").map((entry) => ({
        name: entry.name.replace(location.origin, ""),
        initiatorType: entry.initiatorType,
        transferSize: entry.transferSize,
        encodedBodySize: entry.encodedBodySize,
        decodedBodySize: entry.decodedBodySize,
        duration: +entry.duration.toFixed(1),
      }));
      const catalog = resources.filter((r) => r.name.includes("/data/skymap/"));
      const local = resources.filter((r) => r.name.startsWith("/"));
      const gl = document.createElement("canvas").getContext("webgl2");
      let webglRenderer = null;
      if (gl) {
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        webglRenderer = ext
          ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER);
      }
      return {
        navigation: nav
          ? {
              domContentLoadedMs: +nav.domContentLoadedEventEnd.toFixed(1),
              loadMs: +nav.loadEventEnd.toFixed(1),
              responseEndMs: +nav.responseEnd.toFixed(1),
            }
          : null,
        fcpMs: fcp ? +fcp.startTime.toFixed(1) : null,
        webgl2: Boolean(gl),
        webglRenderer,
        webglUnavailableBanner: document.body.innerText.includes(
          "WebGL2 unavailable",
        ),
        resourceCount: local.length,
        totalTransferBytes: local.reduce((sum, r) => sum + (r.transferSize || 0), 0),
        catalogTransferBytes: catalog.reduce((sum, r) => sum + (r.transferSize || 0), 0),
        catalog: catalog.map(({ name, transferSize, encodedBodySize, decodedBodySize }) => ({
          name,
          transferSize,
          encodedBodySize,
          decodedBodySize,
        })),
        largestResources: [...local]
          .sort((a, b) => (b.transferSize || 0) - (a.transferSize || 0))
          .slice(0, 10)
          .map(({ name, transferSize, duration }) => ({ name, transferSize, duration })),
      };
    });

    const immersive = await measureView(page, cdp, "immersive");

    await page.getByRole("button", { name: /^Top-down$/ }).first().click();
    const topDown = await measureView(page, cdp, "top-down");

    const report = {
      generatedAt: new Date().toISOString(),
      environment: {
        base: BASE,
        viewport: VIEWPORT,
        deviceScaleFactor: 2,
        mobile: true,
        touch: true,
        cpuThrottle: CPU_THROTTLE,
        browser: await browser.version(),
        externalRequests: "blocked",
        location: DELHI.name,
      },
      catalogReadyMs,
      ...loadMetrics,
      blockedExternalRequests: blockedRequests,
      frameTiming: { immersive, topDown },
      consoleErrors,
    };

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const stampedPath = join(OUT_DIR, `skymap-${stamp}.json`);
    const latestPath = join(OUT_DIR, "skymap.json");
    writeFileSync(stampedPath, JSON.stringify(report, null, 2));
    writeFileSync(latestPath, JSON.stringify(report, null, 2));

    const summary = {
      catalogReadyMs,
      fcpMs: report.fcpMs,
      loadMs: report.navigation?.loadMs,
      totalTransferKB: +(report.totalTransferBytes / 1024).toFixed(1),
      catalogTransferKB: +(report.catalogTransferBytes / 1024).toFixed(1),
      webgl2: report.webgl2,
      webglRenderer: report.webglRenderer,
      immersive: {
        dragP95: immersive.drag.p95,
        playP95: immersive.timePlay.p95,
      },
      topDown: {
        dragP95: topDown.drag.p95,
        playP95: topDown.timePlay.p95,
      },
      blockedExternalRequests: blockedRequests,
      consoleErrorCount: consoleErrors.length,
      saved: stampedPath,
    };
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    if (browser) await browser.close().catch(() => {});
    stopServer(server);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
