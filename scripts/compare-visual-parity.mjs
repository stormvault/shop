import { spawnSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startServer } from "../server/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(REPO_ROOT, "dist");

const DEFAULT_BASELINE_DIR =
  process.env.SHOP_BASELINE_DIR ||
  "/home/self/.gemini/antigravity/brain/6d774397-f108-4830-8c36-f7525cb79c20/scratch/polymer-baseline";
const DEFAULT_OUT_DIR =
  process.env.SHOP_PARITY_OUT_DIR ||
  "/home/self/.gemini/antigravity/brain/6d774397-f108-4830-8c36-f7525cb79c20/scratch/lit-comparison";
const CHROME_PATH = process.env.CHROME_PATH || "/usr/bin/google-chrome";

function parseArgs(argv) {
  let baselineDir = DEFAULT_BASELINE_DIR;
  let outDir = DEFAULT_OUT_DIR;
  let maxDiffPercent = 1.5;
  let maxMae = 1.0;
  let maxHeightDelta = 0;
  let reportOnly = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--baseline" && i + 1 < argv.length) {
      baselineDir = argv[(i += 1)];
    } else if (arg.startsWith("--baseline=")) {
      baselineDir = arg.slice("--baseline=".length);
    } else if (arg === "--out" && i + 1 < argv.length) {
      outDir = argv[(i += 1)];
    } else if (arg.startsWith("--out=")) {
      outDir = arg.slice("--out=".length);
    } else if (arg === "--max-diff" && i + 1 < argv.length) {
      maxDiffPercent = Number.parseFloat(argv[(i += 1)]);
    } else if (arg.startsWith("--max-diff=")) {
      maxDiffPercent = Number.parseFloat(arg.slice("--max-diff=".length));
    } else if (arg === "--max-mae" && i + 1 < argv.length) {
      maxMae = Number.parseFloat(argv[(i += 1)]);
    } else if (arg.startsWith("--max-mae=")) {
      maxMae = Number.parseFloat(arg.slice("--max-mae=".length));
    } else if (arg === "--max-height-delta" && i + 1 < argv.length) {
      maxHeightDelta = Number.parseFloat(argv[(i += 1)]);
    } else if (arg.startsWith("--max-height-delta=")) {
      maxHeightDelta = Number.parseFloat(
        arg.slice("--max-height-delta=".length),
      );
    } else if (arg === "--report-only") {
      reportOnly = true;
    }
  }

  return {
    baselineDir: path.resolve(baselineDir),
    outDir: path.resolve(outDir),
    maxDiffPercent,
    maxMae,
    maxHeightDelta,
    reportOnly,
  };
}

/**
 * Waits for fonts, Lit updates, images inside open shadow roots, and CSS transitions.
 * @param {import("playwright").Page} page
 * @param {{ scrollToLoadLazy?: boolean; settleMs?: number }} [options]
 */
async function waitForSettledPage(page, options = {}) {
  const { scrollToLoadLazy = false, settleMs = 550 } = options;

  await page.evaluate(async () => {
    await document.fonts.ready;
  });

  await page.waitForFunction(() => {
    const app = document.querySelector("shop-app");
    return Boolean(
      app && !app.hasAttribute("unresolved") && app.loadComplete === true,
    );
  });

  if (scrollToLoadLazy) {
    await page.evaluate(async () => {
      const maxY = document.body.scrollHeight;
      for (let y = 0; y <= maxY; y += 500) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 40));
      }
      window.scrollTo(0, 0);
    });
  }

  await page.waitForFunction(() => {
    function collectImages(root, out) {
      for (const el of root.querySelectorAll("*")) {
        if (el.tagName === "IMG") {
          out.push(el);
        }
        if (el.shadowRoot) {
          collectImages(el.shadowRoot, out);
        }
      }
    }
    const imgs = [];
    collectImages(document, imgs);
    return imgs.every((img) => {
      const style = window.getComputedStyle(img);
      const rect = img.getBoundingClientRect();
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        (rect.width === 0 && rect.height === 0)
      ) {
        return true;
      }
      if (!img.getAttribute("src")) {
        return true;
      }
      return img.complete;
    });
  });

  if (settleMs > 0) {
    await page.waitForTimeout(settleMs);
  }
}

/**
 * Extracts core layout & shell computed metrics comparable against baseline `metrics.json`.
 * @param {import("playwright").Page} page
 */
async function collectMetrics(page) {
  return page.evaluate(() => {
    function snapRect(el) {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.x * 100) / 100,
        y: Math.round(r.y * 100) / 100,
        width: Math.round(r.width * 100) / 100,
        height: Math.round(r.height * 100) / 100,
      };
    }

    const app = document.querySelector("shop-app");
    const appSr = app?.shadowRoot;
    const header = appSr?.querySelector("#header");
    const toolbar = appSr?.querySelector("shop-toolbar");
    const footer = appSr?.querySelector("footer");
    const cartModal = appSr?.querySelector("shop-cart-modal");
    const cartDialog = cartModal?.shadowRoot?.querySelector("dialog");
    const drawer = appSr?.querySelector("shop-drawer");
    const drawerDialog = drawer?.shadowRoot?.querySelector("dialog");
    const snackbar = appSr?.querySelector("shop-snackbar");

    return {
      title: document.title,
      scroll: {
        x: Math.round(window.scrollX),
        y: Math.round(window.scrollY),
        docScrollWidth: document.documentElement.scrollWidth,
        docScrollHeight: document.documentElement.scrollHeight,
      },
      shopAppRect: snapRect(app),
      headerRect: snapRect(header),
      headerHasShadow: header?.hasAttribute("shadow") ?? false,
      headerTransform: header
        ? window.getComputedStyle(header).transform
        : null,
      toolbarRect: snapRect(toolbar),
      footerRect: snapRect(footer),
      cartDialogRect: cartDialog?.open ? snapRect(cartDialog) : null,
      drawerDialogRect: drawerDialog?.open ? snapRect(drawerDialog) : null,
      snackbarRect: snackbar?.hasAttribute("opened")
        ? snapRect(snackbar)
        : null,
    };
  });
}

/**
 * Builds the exact 2-item localStorage cart payload matching `metrics.json` `cartFixture`.
 * @param {Array<{ category: string; name: string; size: string; quantity: number }>} cartFixture
 */
async function buildLocalStorageCart(cartFixture) {
  const byCategory = new Map();
  const entries = [];
  for (const fixture of cartFixture) {
    if (!byCategory.has(fixture.category)) {
      const jsonPath = path.join(DIST_DIR, "data", `${fixture.category}.json`);
      const items = JSON.parse(await readFile(jsonPath, "utf8"));
      byCategory.set(fixture.category, items);
    }
    const items = byCategory.get(fixture.category);
    const item = items.find((candidate) => candidate.name === fixture.name);
    if (!item) {
      throw new Error(
        `Missing fixture item ${fixture.category}/${fixture.name}`,
      );
    }
    entries.push({
      item,
      quantity: fixture.quantity,
      size: fixture.size,
    });
  }
  return entries;
}

/**
 * Creates a fresh browser context with optional seeded localStorage cart.
 * @param {import("playwright").Browser} browser
 * @param {{ width: number; height: number }} viewport
 * @param {unknown[] | null} cartEntries
 */
async function createScenarioPage(browser, viewport, cartEntries = null) {
  const context = await browser.newContext({
    viewport,
    serviceWorkers: "block",
  });
  if (cartEntries !== null) {
    const serialized = JSON.stringify(cartEntries);
    await context.addInitScript((payload) => {
      window.localStorage.setItem("shop-cart-data", payload);
    }, serialized);
  }
  const page = await context.newPage();
  return { context, page };
}

/**
 * Runs Python PIL+numpy pixel comparison across all captured PNGs against baseline.
 */
function runPixelComparison(baselineDir, outDir, pairs) {
  const pyScript = `
import json, os, sys
import numpy as np
from PIL import Image

payload = json.loads(sys.stdin.read())
baseline_dir = payload["baselineDir"]
out_dir = payload["outDir"]
diff_dir = os.path.join(out_dir, "diffs")
os.makedirs(diff_dir, exist_ok=True)

results = []
for item in payload["pairs"]:
    filename = item["filename"]
    base_path = os.path.join(baseline_dir, filename)
    lit_path = os.path.join(out_dir, filename)
    if not os.path.exists(base_path) or not os.path.exists(lit_path):
        results.append({"filename": filename, "error": "missing file"})
        continue

    base_img = Image.open(base_path).convert("RGB")
    lit_img = Image.open(lit_path).convert("RGB")
    bw, bh = base_img.size
    lw, lh = lit_img.size

    cw, ch = max(bw, lw), max(bh, lh)
    base_canvas = Image.new("RGB", (cw, ch), (255, 255, 255))
    lit_canvas = Image.new("RGB", (cw, ch), (255, 255, 255))
    base_canvas.paste(base_img, (0, 0))
    lit_canvas.paste(lit_img, (0, 0))

    b_arr = np.asarray(base_canvas, dtype=np.int16)
    l_arr = np.asarray(lit_canvas, dtype=np.int16)
    abs_diff = np.abs(b_arr - l_arr)
    max_channel_diff = abs_diff.max(axis=2)

    total_pixels = cw * ch
    # Tolerance 12/255 filters sub-pixel font rasterization / antialiasing jitter while
    # catching all real color, border, layout, shadow, and text-shift differences.
    diff_mask = max_channel_diff > 12
    raw_mask = max_channel_diff > 0
    diff_pixels = int(diff_mask.sum())
    raw_pixels = int(raw_mask.sum())
    diff_pct = (diff_pixels / total_pixels) * 100.0
    raw_pct = (raw_pixels / total_pixels) * 100.0
    mae = float(abs_diff.mean())

    # Highlight differing pixels in vivid red over dimmed baseline.
    vis = (b_arr.astype(np.float32) * 0.35 + 165.0).clip(0, 255).astype(np.uint8)
    vis[diff_mask] = [255, 32, 32]
    diff_name = filename.replace(".png", "-diff.png")
    Image.fromarray(vis).save(os.path.join(diff_dir, diff_name))

    results.append({
        "filename": filename,
        "scenario": item["scenario"],
        "kind": item["kind"],
        "baseSize": [bw, bh],
        "litSize": [lw, lh],
        "widthDelta": lw - bw,
        "heightDelta": lh - bh,
        "diffPixels": diff_pixels,
        "diffPercent": round(diff_pct, 4),
        "rawDiffPercent": round(raw_pct, 4),
        "mae": round(mae, 4),
        "diffPath": os.path.join(diff_dir, diff_name),
    })

print(json.dumps(results))
`;

  const proc = spawnSync("python3", ["-c", pyScript], {
    input: JSON.stringify({ baselineDir, outDir, pairs }),
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });

  if (proc.status !== 0) {
    throw new Error(
      `Python pixel comparison failed (exit ${proc.status}): ${proc.stderr}`,
    );
  }

  return JSON.parse(proc.stdout);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  const distStat = await stat(DIST_DIR).catch(() => null);
  if (!distStat?.isDirectory()) {
    throw new Error(
      `Production dist/ directory not found at ${DIST_DIR}. Run "npm run build" first.`,
    );
  }

  const metricsPath = path.join(args.baselineDir, "metrics.json");
  const baselineMetrics = JSON.parse(await readFile(metricsPath, "utf8"));
  const cartEntries = await buildLocalStorageCart(baselineMetrics.cartFixture);

  await mkdir(args.outDir, { recursive: true });
  await mkdir(path.join(args.outDir, "diffs"), { recursive: true });

  const server = await startServer({
    root: DIST_DIR,
    host: "127.0.0.1",
    port: 0,
  });

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  const capturedPairs = [];
  const litMetricsByScenario = {};

  async function capture(page, scenario, { full = false } = {}) {
    const vpFile = `${scenario}-viewport.png`;
    await page.screenshot({
      path: path.join(args.outDir, vpFile),
      fullPage: false,
    });
    capturedPairs.push({ scenario, kind: "viewport", filename: vpFile });

    litMetricsByScenario[scenario] = await collectMetrics(page);

    if (full) {
      const fullFile = `${scenario}-full.png`;
      await page.screenshot({
        path: path.join(args.outDir, fullFile),
        fullPage: true,
      });
      capturedPairs.push({ scenario, kind: "full", filename: fullFile });
    }
  }

  try {
    // 1. Home (1280, 1440, 375)
    for (const [scenario, viewport] of [
      ["home-desktop-1280", { width: 1280, height: 800 }],
      ["home-desktop-1440", { width: 1440, height: 900 }],
      ["home-mobile-375", { width: 375, height: 812 }],
    ]) {
      const { context, page } = await createScenarioPage(browser, viewport);
      await page.goto(`${server.url}/`, { waitUntil: "domcontentloaded" });
      await waitForSettledPage(page);
      await capture(page, scenario, { full: true });
      await context.close();
    }

    // 2. List Desktop (1280 + scrolled y=400) & List Mobile (375)
    {
      const { context, page } = await createScenarioPage(browser, {
        width: 1280,
        height: 800,
      });
      await page.goto(`${server.url}/list/mens_outerwear`, {
        waitUntil: "domcontentloaded",
      });
      await waitForSettledPage(page, { scrollToLoadLazy: true });
      await capture(page, "list-desktop-1280", { full: true });

      // Scroll down to y=400 so header condenses to -64px keeping 66px sticky tabs + waterfall shadow.
      await page.evaluate(async () => {
        window.scrollTo(0, 400);
        await new Promise((r) => setTimeout(r, 500));
      });
      await capture(page, "list-scrolled-desktop-1280", { full: false });
      await context.close();
    }

    {
      const { context, page } = await createScenarioPage(browser, {
        width: 375,
        height: 812,
      });
      await page.goto(`${server.url}/list/mens_outerwear`, {
        waitUntil: "domcontentloaded",
      });
      await waitForSettledPage(page, { scrollToLoadLazy: true });
      await capture(page, "list-mobile-375", { full: true });
      await context.close();
    }

    // 3. Detail & Cart Modal (Desktop 1280 & Mobile 375)
    for (const [detailScenario, modalScenario, viewport] of [
      [
        "detail-desktop-1280",
        "cart-modal-desktop-1280",
        { width: 1280, height: 800 },
      ],
      [
        "detail-mobile-375",
        "cart-modal-mobile-375",
        { width: 375, height: 812 },
      ],
    ]) {
      const { context, page } = await createScenarioPage(browser, viewport);
      await page.goto(
        `${server.url}/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip`,
        { waitUntil: "domcontentloaded" },
      );
      await waitForSettledPage(page, { settleMs: 650 });
      await capture(page, detailScenario, { full: true });

      await page
        .locator("shop-app >> shop-detail >> .detail shop-button button")
        .click();
      await page.waitForFunction(() => {
        const app = document.querySelector("shop-app");
        const modal = app?.shadowRoot?.querySelector("shop-cart-modal");
        const dialog = modal?.shadowRoot?.querySelector("dialog");
        return Boolean(
          dialog?.open &&
          window.getComputedStyle(dialog).transform ===
            "matrix(1, 0, 0, 1, 0, 0)",
        );
      });
      await page.waitForTimeout(100);
      await capture(page, modalScenario, { full: false });
      await context.close();
    }

    // 4. Cart (Empty 1280, Populated 1280 / 375 / 360)
    {
      const { context, page } = await createScenarioPage(browser, {
        width: 1280,
        height: 800,
      });
      await page.goto(`${server.url}/cart`, { waitUntil: "domcontentloaded" });
      await waitForSettledPage(page);
      await capture(page, "cart-empty-desktop-1280", { full: true });
      await context.close();
    }

    for (const [scenario, viewport] of [
      ["cart-populated-desktop-1280", { width: 1280, height: 800 }],
      ["cart-populated-mobile-375", { width: 375, height: 812 }],
      ["cart-populated-mobile-360", { width: 360, height: 640 }],
    ]) {
      const { context, page } = await createScenarioPage(
        browser,
        viewport,
        cartEntries,
      );
      await page.goto(`${server.url}/cart`, { waitUntil: "domcontentloaded" });
      await waitForSettledPage(page);
      await capture(page, scenario, { full: true });
      await context.close();
    }

    // 5. Checkout (Desktop default, Desktop errors, Desktop billing, Mobile 375)
    {
      const { context, page } = await createScenarioPage(
        browser,
        { width: 1280, height: 800 },
        cartEntries,
      );
      await page.goto(`${server.url}/checkout`, {
        waitUntil: "domcontentloaded",
      });
      await waitForSettledPage(page);
      await capture(page, "checkout-desktop-1280", { full: true });

      // Errors state
      await page
        .locator(
          'shop-app >> shop-checkout >> #submitBox button[type="submit"]',
        )
        .click();
      await page.waitForTimeout(350);
      await capture(page, "checkout-errors-desktop-1280", { full: true });
      await context.close();
    }

    {
      const { context, page } = await createScenarioPage(
        browser,
        { width: 1280, height: 800 },
        cartEntries,
      );
      await page.goto(`${server.url}/checkout`, {
        waitUntil: "domcontentloaded",
      });
      await waitForSettledPage(page);
      await page.locator("shop-app >> shop-checkout >> #setBilling").check();
      // Scroll to bottom matching baseline's billing-focused viewport capture.
      await page.evaluate(async () => {
        window.scrollTo(
          0,
          Math.max(0, document.body.scrollHeight - window.innerHeight),
        );
        await new Promise((r) => setTimeout(r, 350));
      });

      // Capture viewport scrolled to focused #billAddress (matching baseline).
      const vpFile = "checkout-billing-desktop-1280-viewport.png";
      await page.screenshot({
        path: path.join(args.outDir, vpFile),
        fullPage: false,
      });
      capturedPairs.push({
        scenario: "checkout-billing-desktop-1280",
        kind: "viewport",
        filename: vpFile,
      });

      // Scroll back to y=0 for full-page capture with top header at y=0 (matching baseline).
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      litMetricsByScenario["checkout-billing-desktop-1280"] =
        await collectMetrics(page);
      const fullFile = "checkout-billing-desktop-1280-full.png";
      await page.screenshot({
        path: path.join(args.outDir, fullFile),
        fullPage: true,
      });
      capturedPairs.push({
        scenario: "checkout-billing-desktop-1280",
        kind: "full",
        filename: fullFile,
      });
      await context.close();
    }

    {
      const { context, page } = await createScenarioPage(
        browser,
        { width: 375, height: 812 },
        cartEntries,
      );
      await page.goto(`${server.url}/checkout`, {
        waitUntil: "domcontentloaded",
      });
      await waitForSettledPage(page);
      await capture(page, "checkout-mobile-375", { full: true });
      await context.close();
    }

    // 6. Drawer (Mobile 375 on /list/mens_outerwear and on /)
    for (const [scenario, route] of [
      ["drawer-mobile-375", "/list/mens_outerwear"],
      ["drawer-home-mobile-375", "/"],
    ]) {
      const { context, page } = await createScenarioPage(browser, {
        width: 375,
        height: 812,
      });
      await page.goto(`${server.url}${route}`, {
        waitUntil: "domcontentloaded",
      });
      await waitForSettledPage(page);
      await page.locator("shop-app >> .menu-btn").click();
      await page.waitForTimeout(400);
      await capture(page, scenario, { full: false });
      await context.close();
    }

    // 7. 404 (Desktop 1280 & Mobile 375)
    for (const [scenario, viewport] of [
      ["not-found-desktop-1280", { width: 1280, height: 800 }],
      ["not-found-mobile-375", { width: 375, height: 812 }],
    ]) {
      const { context, page } = await createScenarioPage(browser, viewport);
      await page.goto(`${server.url}/nonexistent`, {
        waitUntil: "domcontentloaded",
      });
      await waitForSettledPage(page);
      await capture(page, scenario, { full: true });
      await context.close();
    }

    // 8. Offline Snackbar + Offline Warning (Desktop 1280)
    {
      const { context, page } = await createScenarioPage(browser, {
        width: 1280,
        height: 800,
      });
      // Pre-warm hero image cache (`/`) and load the lazy `shop-list` chunk online,
      // then go offline and navigate to uncached `ladies_tshirts` (matching baseline).
      await page.goto(`${server.url}/`, { waitUntil: "domcontentloaded" });
      await waitForSettledPage(page);
      await page
        .locator('shop-app >> shop-tabs >> a[href="/list/mens_outerwear"]')
        .click();
      await page
        .locator("shop-app >> shop-list >> header h1")
        .waitFor({ state: "visible" });
      await page.waitForTimeout(250);

      await context.setOffline(true);
      await page
        .locator('shop-app >> shop-tabs >> a[href="/list/ladies_tshirts"]')
        .click();
      await page
        .locator("shop-app >> shop-list >> shop-network-warning")
        .waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const app = document.querySelector("shop-app");
        const sb = app?.shadowRoot?.querySelector("shop-snackbar");
        const list = app?.shadowRoot?.querySelector("shop-list");
        const heroImg = list?.shadowRoot
          ?.querySelector("shop-image.hero-image")
          ?.shadowRoot?.querySelector("img");
        return Boolean(
          sb?.hasAttribute("opened") &&
          window.getComputedStyle(sb).transform ===
            "matrix(1, 0, 0, 1, 0, 0)" &&
          heroImg &&
          window.getComputedStyle(heroImg).opacity === "1",
        );
      });
      await page.waitForTimeout(200);
      await capture(page, "offline-snackbar-desktop-1280", { full: false });

      // Dismiss snackbar to capture pure offline warning (matching baseline).
      await page.evaluate(() => {
        const app = document.querySelector("shop-app");
        const snackbar = app?.shadowRoot?.querySelector("shop-snackbar");
        if (snackbar && typeof snackbar.close === "function") {
          snackbar.close();
        }
      });
      await page.waitForTimeout(350);
      await capture(page, "offline-warning-desktop-1280", { full: true });
      await context.close();
    }

    // 9. Offline Snackbar (Mobile 375 on /)
    {
      const { context, page } = await createScenarioPage(browser, {
        width: 375,
        height: 812,
      });
      await page.goto(`${server.url}/`, { waitUntil: "domcontentloaded" });
      await waitForSettledPage(page);
      await context.setOffline(true);
      await page.waitForFunction(() => {
        const app = document.querySelector("shop-app");
        const sb = app?.shadowRoot?.querySelector("shop-snackbar");
        return Boolean(
          sb?.hasAttribute("opened") &&
          window.getComputedStyle(sb).transform === "matrix(1, 0, 0, 1, 0, 0)",
        );
      });
      await page.waitForTimeout(100);
      await capture(page, "offline-snackbar-mobile-375", { full: false });
      await context.close();
    }

    // 10. Network Error (Desktop 1280, online=true, aborted JSON fetch -> "Couldn't reach the server")
    {
      const { context, page } = await createScenarioPage(browser, {
        width: 1280,
        height: 800,
      });
      await page.route("**/data/ladies_tshirts.json", (route) => route.abort());
      await page.goto(`${server.url}/list/ladies_tshirts`, {
        waitUntil: "domcontentloaded",
      });
      await page
        .locator("shop-app >> shop-list >> shop-network-warning")
        .waitFor({ state: "visible" });
      await waitForSettledPage(page, { settleMs: 350 });
      await capture(page, "network-error-desktop-1280", { full: true });
      await context.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }

  const pixelResults = runPixelComparison(
    args.baselineDir,
    args.outDir,
    capturedPairs,
  );

  // Merge geometry deltas against baseline metrics.json
  const geometrySummary = {};
  for (const [scenario, lit] of Object.entries(litMetricsByScenario)) {
    const base = baselineMetrics.scenarios[scenario];
    if (!base) continue;
    geometrySummary[scenario] = {
      docHeightBase: base.scroll.docScrollHeight,
      docHeightLit: lit.scroll.docScrollHeight,
      docHeightDelta: lit.scroll.docScrollHeight - base.scroll.docScrollHeight,
      headerHeightBase: base.header?.host?.rect?.height ?? null,
      headerHeightLit: lit.headerRect?.height ?? null,
      headerHasShadowBase: base.header?.host?.hasShadowAttr ?? null,
      headerHasShadowLit: lit.headerHasShadow,
      footerHeightBase: base.footer?.rect?.height ?? null,
      footerHeightLit: lit.footerRect?.height ?? null,
    };
  }

  const report = {
    generatedAt: new Date().toISOString(),
    baselineDir: args.baselineDir,
    outDir: args.outDir,
    thresholds: {
      maxDiffPercent: args.maxDiffPercent,
      maxMae: args.maxMae,
      maxHeightDelta: args.maxHeightDelta,
    },
    pixelResults,
    geometrySummary,
  };
  await writeFile(
    path.join(args.outDir, "parity-report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );

  console.log(
    "\nScenario PNG                                     Base        Lit         ΔH    Diff%   MAE",
  );
  console.log("-".repeat(94));
  const failures = [];
  for (const r of pixelResults) {
    if (r.error) {
      failures.push(`${r.filename}: ${r.error}`);
      console.log(`${r.filename.padEnd(48)} ERROR: ${r.error}`);
      continue;
    }
    const baseSz = `${r.baseSize[0]}x${r.baseSize[1]}`.padEnd(11);
    const litSz = `${r.litSize[0]}x${r.litSize[1]}`.padEnd(11);
    const dH = `${r.heightDelta >= 0 ? "+" : ""}${r.heightDelta}`.padEnd(5);
    const pct = `${r.diffPercent.toFixed(3)}%`.padEnd(7);
    const mae = r.mae.toFixed(3);
    const flag =
      r.diffPercent > args.maxDiffPercent ||
      r.mae > args.maxMae ||
      Math.abs(r.heightDelta) > args.maxHeightDelta ||
      r.widthDelta !== 0
        ? " <-- CHECK"
        : "";
    console.log(
      `${r.filename.padEnd(48)} ${baseSz} ${litSz} ${dH} ${pct} ${mae}${flag}`,
    );
    if (flag) {
      failures.push(
        `${r.filename}: diff=${r.diffPercent.toFixed(3)}% (max ${args.maxDiffPercent}%), mae=${r.mae.toFixed(3)} (max ${args.maxMae}), sizeDelta=(${r.widthDelta}px, ${r.heightDelta}px) (max ±${args.maxHeightDelta}px)`,
      );
    }
  }

  const avgDiff =
    pixelResults.reduce((sum, r) => sum + (r.diffPercent ?? 0), 0) /
    pixelResults.length;
  const maxDiff = Math.max(...pixelResults.map((r) => r.diffPercent ?? 0));
  console.log("-".repeat(94));
  console.log(
    `Compared ${pixelResults.length} PNGs across ${Object.keys(litMetricsByScenario).length} scenarios | avg diff: ${avgDiff.toFixed(3)}% | max diff: ${maxDiff.toFixed(3)}% | report: ${path.join(args.outDir, "parity-report.json")}`,
  );

  if (failures.length > 0 && !args.reportOnly) {
    console.error(
      `\nVisual parity check exceeded thresholds on ${failures.length} PNG(s):`,
    );
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }
}

await main();
