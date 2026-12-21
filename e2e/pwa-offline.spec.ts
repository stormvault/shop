import { expect, test, type Page } from "@playwright/test";

interface CspViolationRecord {
  blockedURI: string;
  violatedDirective: string;
  effectiveDirective: string;
  disposition: string;
  sourceFile: string;
  lineNumber: number;
  sample: string;
}

interface PageGuards {
  consoleErrors: string[];
  pageErrors: string[];
  getCspViolations: () => Promise<CspViolationRecord[]>;
}

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
}

interface WebAppManifest {
  name: string;
  short_name: string;
  start_url: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: ManifestIcon[];
}

async function attachZeroErrorGuards(page: Page): Promise<PageGuards> {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  await page.addInitScript(() => {
    const target = window as unknown as {
      __cspViolations?: CspViolationRecord[];
    };
    target.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      target.__cspViolations?.push({
        blockedURI: event.blockedURI,
        violatedDirective: event.violatedDirective,
        effectiveDirective: event.effectiveDirective,
        disposition: event.disposition,
        sourceFile: event.sourceFile,
        lineNumber: event.lineNumber,
        sample: event.sample,
      });
    });
  });

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  const getCspViolations = async (): Promise<CspViolationRecord[]> =>
    page.evaluate(() => {
      const target = window as unknown as {
        __cspViolations?: CspViolationRecord[];
      };
      return target.__cspViolations ?? [];
    });

  return { consoleErrors, pageErrors, getCspViolations };
}

test.describe("PWA manifest, Service Worker offline caching, and CSP", () => {
  test("serves valid manifest.json, all 4 icon PNGs, and Modern Web Guidance security headers", async ({
    request,
  }) => {
    const htmlRes = await request.get("/");
    expect(htmlRes.status()).toBe(200);
    const headers = htmlRes.headers();
    expect(headers["cache-control"]).toBe("no-cache");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["cross-origin-opener-policy"]).toBe(
      "same-origin-allow-popups",
    );
    expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");

    const csp = headers["content-security-policy"] ?? "";
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("require-trusted-types-for 'script'");
    expect(csp).toContain("trusted-types lit-html dompurify shop-sw");

    const manifestRes = await request.get("/manifest.json");
    expect(manifestRes.status()).toBe(200);
    expect(manifestRes.headers()["content-type"]).toContain(
      "application/manifest+json",
    );

    const manifest = (await manifestRes.json()) as WebAppManifest;
    expect(manifest.name).toBe("SHOP");
    expect(manifest.short_name).toBe("SHOP");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#fff");
    expect(manifest.background_color).toBe("#fff");
    expect(manifest.icons).toHaveLength(4);

    for (const icon of manifest.icons) {
      const iconPath = icon.src.startsWith("/") ? icon.src : `/${icon.src}`;
      const iconRes = await request.get(iconPath);
      expect(iconRes.status(), `Icon ${iconPath} must return 200`).toBe(200);
      expect(iconRes.headers()["content-type"]).toBe("image/png");
      expect((await iconRes.body()).byteLength).toBeGreaterThan(0);
    }
  });

  test("registers Workbox SW post-first-render, caches visited catalog offline, warns on uncached routes, and auto-reconnects online with zero CSP/page errors", async ({
    page,
    context,
  }) => {
    const guards = await attachZeroErrorGuards(page);

    await page.goto("/", { waitUntil: "domcontentloaded" });

    // Confirm app shell resolved and desktop tabs hydrated after lazy bootstrap.
    await expect(page.locator("shop-app")).not.toHaveAttribute(
      "unresolved",
      "",
    );
    await expect(
      page.locator('shop-app >> shop-tabs >> a[href="/list/mens_outerwear"]'),
    ).toBeVisible();

    // Wait for post-first-render Service Worker registration, activation, and client claim.
    await page.waitForFunction(async () => {
      if (!("serviceWorker" in navigator)) {
        return false;
      }
      const reg = await navigator.serviceWorker.ready;
      return (
        Boolean(reg.active) &&
        reg.active?.state === "activated" &&
        Boolean(navigator.serviceWorker.controller)
      );
    });

    const swState = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const cacheNames = await caches.keys();
      return {
        scriptURL: reg.active?.scriptURL ?? "",
        state: reg.active?.state ?? "",
        controllerURL: navigator.serviceWorker.controller?.scriptURL ?? "",
        hasPrecache: cacheNames.some((name) =>
          name.startsWith("workbox-precache"),
        ),
      };
    });
    expect(swState.scriptURL).toMatch(/\/service-worker\.js$/);
    expect(swState.state).toBe("activated");
    expect(swState.controllerURL).toMatch(/\/service-worker\.js$/);
    expect(swState.hasPrecache).toBe(true);

    // Visit Men's Outerwear list online and verify items + images populate Workbox runtime caches.
    await page
      .locator('shop-app >> shop-tabs >> a[href="/list/mens_outerwear"]')
      .click();
    await expect(page).toHaveURL(/\/list\/mens_outerwear$/);

    const listHeader = page.locator("shop-app >> shop-list >> header h1");
    await expect(listHeader).toHaveText("Men's Outerwear");
    await expect(
      page.locator("shop-app >> shop-list >> header span"),
    ).toHaveText("(16 items)");

    // Browse the list online so lazy-loaded product images populate Workbox's runtime cache.
    const listImages = page.locator(
      "shop-app >> shop-list >> shop-list-item >> shop-image >> img",
    );
    await expect(listImages).toHaveCount(16);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect
      .poll(() =>
        listImages.evaluateAll((imgs: HTMLImageElement[]) =>
          imgs.every((img) => img.complete && img.naturalWidth > 0),
        ),
      )
      .toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));

    // Visit Men's Tech Shell Full-Zip detail page online so its large image is runtime-cached.
    await page
      .locator(
        'shop-app >> shop-list >> a[href="/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip"]',
      )
      .click();
    await expect(page).toHaveURL(
      /\/detail\/mens_outerwear\/Men\+s\+Tech\+Shell\+Full-Zip$/,
    );
    await expect(
      page.locator("shop-app >> shop-detail >> .detail h1"),
    ).toHaveText("Men's Tech Shell Full-Zip");
    await expect(page.locator("shop-app >> shop-detail >> .price")).toHaveText(
      "$50.20",
    );
    await expect(
      page.locator("shop-app >> shop-detail >> #desc"),
    ).toContainText("versatile full-zip");

    const detailImg = page.locator(
      "shop-app >> shop-detail >> shop-image >> img",
    );
    await expect
      .poll(() =>
        detailImg.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
      )
      .toBe(true);

    // Confirm Workbox runtime caches now hold category JSON and product images.
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const dataCache = await caches.open("shop-data-json");
          const imgCache = await caches.open("shop-data-images");
          const dataKeys = await dataCache.keys();
          const imgKeys = await imgCache.keys();
          return {
            hasMensOuterwearJson: dataKeys.some((r) =>
              r.url.endsWith("/data/mens_outerwear.json"),
            ),
            hasDetailLargeImage: imgKeys.some((r) =>
              r.url.includes("/data/images/10-15068A.jpg"),
            ),
          };
        }),
      )
      .toEqual({
        hasMensOuterwearJson: true,
        hasDetailLargeImage: true,
      });

    // Zero errors/violations across the entire online journey + Trusted Types rendering.
    expect(guards.consoleErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);

    // Switch browser context OFFLINE and verify offline snackbar notification.
    await context.setOffline(true);

    const snackbar = page.locator("shop-app >> shop-snackbar");
    await expect(snackbar).toBeVisible();
    await expect(snackbar).toContainText("You are offline");

    // Deep-link RELOAD on cached detail page while OFFLINE.
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.locator("shop-app >> shop-detail >> .detail h1"),
    ).toHaveText("Men's Tech Shell Full-Zip");
    await expect(page.locator("shop-app >> shop-detail >> .price")).toHaveText(
      "$50.20",
    );
    const offlineDetailImg = page.locator(
      "shop-app >> shop-detail >> shop-image >> img",
    );
    await expect
      .poll(() =>
        offlineDetailImg.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
      )
      .toBe(true);

    // Deep-link navigation / reload on cached list page while OFFLINE.
    await page.goto("/list/mens_outerwear", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app >> shop-list >> header h1")).toHaveText(
      "Men's Outerwear",
    );
    await expect(
      page.locator("shop-app >> shop-list >> header span"),
    ).toHaveText("(16 items)");
    const offlineListImgs = page.locator(
      "shop-app >> shop-list >> shop-list-item >> shop-image >> img",
    );
    await expect(offlineListImgs).toHaveCount(16);
    await expect
      .poll(() =>
        offlineListImgs.evaluateAll((imgs: HTMLImageElement[]) =>
          imgs.every((img) => img.complete && img.naturalWidth > 0),
        ),
      )
      .toBe(true);

    // Still strictly zero console errors, page errors, and CSP violations on offline cached reloads!
    expect(guards.consoleErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);

    // Navigate to an UNCACHED category while OFFLINE -> expect <shop-network-warning>.
    await expect(
      page.locator('shop-app >> shop-tabs >> a[href="/list/ladies_tshirts"]'),
    ).toBeVisible();
    await page
      .locator('shop-app >> shop-tabs >> a[href="/list/ladies_tshirts"]')
      .click();
    await expect(page).toHaveURL(/\/list\/ladies_tshirts$/);

    const networkWarning = page.locator(
      "shop-app >> shop-list >> shop-network-warning",
    );
    await expect(networkWarning).toBeVisible();
    await expect(networkWarning).toContainText("No internet connection");

    // Capture console error count before restoring online: only network disconnect fetch errors
    // from the intentionally uncached `ladies_tshirts.json` request are expected while offline.
    const unexpectedOfflineErrors = guards.consoleErrors.filter(
      (text) =>
        !/ERR_INTERNET_DISCONNECTED|Failed to load resource|no-response/i.test(
          text,
        ),
    );
    expect(unexpectedOfflineErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);

    const errorCountBeforeOnline = guards.consoleErrors.length;

    // Restore network ONLINE -> verify "You are online" snackbar and automatic reconnect!
    await context.setOffline(false);

    const onlineSnackbar = page.locator("shop-app >> shop-snackbar");
    await expect(onlineSnackbar).toContainText("You are online");

    await expect(page.locator("shop-app >> shop-list >> header h1")).toHaveText(
      "Ladies T-Shirts",
    );
    await expect(
      page.locator("shop-app >> shop-list >> header span"),
    ).toHaveText("(19 items)");
    await expect(networkWarning).toBeHidden();

    // Zero new console errors after going back online, zero page errors, zero CSP violations!
    expect(guards.consoleErrors.slice(errorCountBeforeOnline)).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);
  });

  test("loads all lazy views, cart modal, checkout, and 404 under strict CSP and Trusted Types with zero violations", async ({
    page,
  }) => {
    const guards = await attachZeroErrorGuards(page);

    await page.goto("/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.locator("shop-app >> shop-detail >> .detail h1"),
    ).toHaveText("Men's Tech Shell Full-Zip");

    // Add item to cart -> lazy-loads and opens <shop-cart-modal> under strict CSP + Trusted Types.
    await page
      .locator(
        'shop-app >> shop-detail >> button[aria-label="Add this item to cart"]',
      )
      .click();
    const cartModal = page.locator("shop-app >> shop-cart-modal >> dialog");
    await expect(cartModal).toBeVisible();
    await expect(cartModal).toContainText("Added to cart");

    // Navigate to Cart -> lazy-loads <shop-cart> and <shop-cart-item>.
    await cartModal.locator('a[href="/cart"]').click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.locator("shop-app >> shop-cart >> header h1")).toHaveText(
      "Your Cart",
    );
    await expect(page.locator("shop-app >> shop-cart >> .subtotal")).toHaveText(
      "$50.20",
    );

    // Navigate to Checkout -> lazy-loads <shop-checkout>.
    await page.locator('shop-app >> shop-cart >> a[href="/checkout"]').click();
    await expect(page).toHaveURL(/\/checkout$/);
    await expect(
      page.locator("shop-app >> shop-checkout >> header h1").first(),
    ).toHaveText("Checkout");

    // Navigate to unknown route -> lazy-loads <shop-404-warning>.
    await page.goto("/nonexistent-route", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app >> shop-404-warning >> h1")).toHaveText(
      "Sorry, we couldn't find that page",
    );

    expect(guards.consoleErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);
  });
});
