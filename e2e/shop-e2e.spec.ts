import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

interface CspViolationRecord {
  blockedURI: string;
  violatedDirective: string;
  effectiveDirective: string;
}

async function attachErrorGuards(page: Page) {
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
      });
    });
  });

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  return {
    consoleErrors,
    pageErrors,
    getCspViolations: () =>
      page.evaluate(() => {
        const target = window as unknown as {
          __cspViolations?: CspViolationRecord[];
        };
        return target.__cspViolations ?? [];
      }),
  };
}

async function expectZeroCriticalOrSeriousA11yViolations(
  page: Page,
  contextLabel: string,
): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const severe = results.violations.filter(
    (violation) =>
      violation.impact === "critical" || violation.impact === "serious",
  );

  expect(
    severe.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        failureSummary: n.failureSummary,
      })),
    })),
    `Expected 0 critical/serious WCAG 2.1 AA violations on ${contextLabel}`,
  ).toEqual([]);
}

/**
 * Returns the deepest activeElement across open shadow roots.
 */
async function getDeepActiveElementInfo(
  page: Page,
): Promise<{ tagName: string; id: string; href: string | null }> {
  return page.evaluate(() => {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return {
      tagName: active?.tagName.toLowerCase() ?? "",
      id: active?.id ?? "",
      href: active?.getAttribute("href") ?? null,
    };
  });
}

test.describe("SHOP E2E user journeys and WCAG 2.1 AA accessibility", () => {
  test("desktop shopping journey: Home -> List (scroll memory) -> Detail -> Cart Modal -> Cart (localStorage) -> Checkout validation, billing, submission & reload reset", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const guards = await attachErrorGuards(page);

    // 1. Home -> List (mens_outerwear)
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app")).not.toHaveAttribute(
      "unresolved",
      "",
    );
    await expect(
      page.locator('shop-app >> shop-tabs >> a[href="/list/mens_outerwear"]'),
    ).toBeVisible();

    await page
      .locator('shop-app >> shop-tabs >> a[href="/list/mens_outerwear"]')
      .click();
    await expect(page).toHaveURL(/\/list\/mens_outerwear$/);
    await expect(page.locator("shop-app >> shop-list >> header h1")).toHaveText(
      "Men's Outerwear",
    );
    await expect(
      page.locator("shop-app >> shop-list >> header span"),
    ).toHaveText("(16 items)");

    // Scroll down on List, visit Detail, then return via Back button to verify scroll memory.
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);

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

    // Back button returns to /list/mens_outerwear and restores scrollY = 400.
    await page.locator("shop-app >> .back-btn").click();
    await expect(page).toHaveURL(/\/list\/mens_outerwear$/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);

    // Return to Detail page for purchase flow.
    await page
      .locator(
        'shop-app >> shop-list >> a[href="/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip"]',
      )
      .click();
    await expect(
      page.locator("shop-app >> shop-detail >> .detail h1"),
    ).toHaveText("Men's Tech Shell Full-Zip");

    // Verify sanitized HTML description rendered cleanly (e.g. <ul><li>, zero <script>).
    const desc = page.locator("shop-app >> shop-detail >> #desc");
    await expect(desc).toContainText("versatile full-zip");
    expect(await desc.locator("ul li").count()).toBeGreaterThan(0);
    expect(await desc.locator("script").count()).toBe(0);

    // Select Size L, Quantity 2, Add to Cart.
    await page
      .locator("shop-app >> shop-detail >> #sizeSelect")
      .selectOption("L");
    await page
      .locator("shop-app >> shop-detail >> #quantitySelect")
      .selectOption("2");
    await page
      .locator("shop-app >> shop-detail >> .detail shop-button button")
      .click();

    // Cart Modal opens and autofocuses #viewCartAnchor.
    const cartModalDialog = page.locator(
      "shop-app >> shop-cart-modal >> dialog",
    );
    await expect(cartModalDialog).toBeVisible();
    await expect(cartModalDialog).toContainText("Added to cart");
    await expect
      .poll(() => getDeepActiveElementInfo(page))
      .toMatchObject({ tagName: "a", id: "viewCartAnchor", href: "/cart" });

    // Cart badge reflects 2 items.
    await expect(page.locator("shop-app >> .cart-badge")).toHaveText("2");

    // Navigate to Cart via View Cart link.
    await cartModalDialog.locator("#viewCartAnchor").click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.locator("shop-app >> shop-cart >> header h1")).toHaveText(
      "Your Cart",
    );
    await expect(page.locator("shop-app >> shop-cart >> .subtotal")).toHaveText(
      "$100.40",
    );

    // Update quantity from 2 to 3, reload page, and verify localStorage persistence.
    await page
      .locator("shop-app >> shop-cart >> shop-cart-item >> #quantitySelect")
      .selectOption("3");
    await expect(page.locator("shop-app >> shop-cart >> .subtotal")).toHaveText(
      "$150.60",
    );
    await expect(page.locator("shop-app >> .cart-badge")).toHaveText("3");

    const storedBeforeReload = await page.evaluate(() =>
      window.localStorage.getItem("shop-cart-data"),
    );
    expect(storedBeforeReload).toBeTruthy();
    expect(JSON.parse(storedBeforeReload!)).toMatchObject([
      {
        size: "L",
        quantity: 3,
        item: { name: "Men+s+Tech+Shell+Full-Zip" },
      },
    ]);

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app >> shop-cart >> .subtotal")).toHaveText(
      "$150.60",
    );
    await expect(page.locator("shop-app >> .cart-badge")).toHaveText("3");

    // Navigate to Checkout.
    await page.locator('shop-app >> shop-cart >> a[href="/checkout"]').click();
    await expect(page).toHaveURL(/\/checkout$/);
    await expect(
      page.locator('shop-app >> shop-checkout >> div[state="init"] header h1'),
    ).toHaveText("Checkout");

    // Empty submit -> 9 invalid required fields + ARIA + .error-msg + focus #accountEmail.
    const submitBtn = page.locator(
      'shop-app >> shop-checkout >> #submitBox button[type="submit"]',
    );
    await submitBtn.click();

    const expectedInvalidIds = [
      "accountEmail",
      "accountPhone",
      "shipAddress",
      "shipCity",
      "shipState",
      "shipZip",
      "ccName",
      "ccNumber",
      "ccCVV",
    ];
    for (const id of expectedInvalidIds) {
      const field = page.locator(`shop-app >> shop-checkout >> #${id}`);
      await expect(field).toHaveAttribute("aria-invalid", "true");
      await expect(field).toHaveAttribute("aria-describedby", `${id}Error`);
      await expect(
        page.locator(`shop-app >> shop-checkout >> #${id}Error`),
      ).toBeVisible();
    }
    await expect
      .poll(() => getDeepActiveElementInfo(page))
      .toMatchObject({ tagName: "input", id: "accountEmail" });

    // Toggle #setBilling -> billing section expands and #billAddress receives focus.
    const setBilling = page.locator("shop-app >> shop-checkout >> #setBilling");
    const billAddress = page.locator(
      "shop-app >> shop-checkout >> #billAddress",
    );
    await expect(billAddress).toBeHidden();
    await setBilling.check();
    await expect(billAddress).toBeVisible();
    await expect
      .poll(() => getDeepActiveElementInfo(page))
      .toMatchObject({ tagName: "input", id: "billAddress" });

    // Fill all required fields (including expanded billing address) and submit valid order.
    await page
      .locator("shop-app >> shop-checkout >> #accountEmail")
      .fill("shopper@example.com");
    await page
      .locator("shop-app >> shop-checkout >> #accountPhone")
      .fill("4155550199");
    await page
      .locator("shop-app >> shop-checkout >> #shipAddress")
      .fill("1600 Amphitheatre Pkwy");
    await page
      .locator("shop-app >> shop-checkout >> #shipCity")
      .fill("Mountain View");
    await page.locator("shop-app >> shop-checkout >> #shipState").fill("CA");
    await page.locator("shop-app >> shop-checkout >> #shipZip").fill("94043");
    await billAddress.fill("100 Market Street");
    await page
      .locator("shop-app >> shop-checkout >> #billCity")
      .fill("San Francisco");
    await page.locator("shop-app >> shop-checkout >> #billState").fill("CA");
    await page.locator("shop-app >> shop-checkout >> #billZip").fill("94105");
    await page
      .locator("shop-app >> shop-checkout >> #ccName")
      .fill("Ada Lovelace");
    await page
      .locator("shop-app >> shop-checkout >> #ccNumber")
      .fill("4111 1111 1111 1111");
    await page.locator("shop-app >> shop-checkout >> #ccCVV").fill("123");

    await submitBtn.click();

    // Verify <shop-spinner> activates during the simulated 1s submission delay.
    const spinner = page.locator("shop-app >> shop-checkout >> shop-spinner");
    await expect(spinner).toHaveAttribute("active", "");

    // Verify transition to /checkout/success and cart + localStorage cleared.
    await expect(page).toHaveURL(/\/checkout\/success$/);
    await expect(
      page.locator('shop-app >> shop-checkout >> header[state="success"] h1'),
    ).toHaveText("Thank you");
    await expect(spinner).not.toHaveAttribute("active", "");

    await expect
      .poll(() =>
        page.evaluate(() => window.localStorage.getItem("shop-cart-data")),
      )
      .toBe("[]");
    await expect(page.locator("shop-app >> .cart-badge")).toBeHidden();

    // Direct reload of /checkout/success must reset checkout state back to init (empty cart).
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.locator('shop-app >> shop-checkout >> header[state="success"]'),
    ).toBeHidden();
    await expect(
      page.locator(
        'shop-app >> shop-checkout >> div[state="init"] .empty-cart',
      ),
    ).toBeVisible();

    expect(guards.consoleErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);
  });

  test("mobile journeys (375x812 & 360x640): drawer, back button, 64px fixed-bottom CTA, mobile bottom-sheet modal, and narrow 360px stacked cart item", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const guards = await attachErrorGuards(page);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app")).not.toHaveAttribute(
      "unresolved",
      "",
    );

    // Open mobile <shop-drawer> via menu button.
    const menuBtn = page.locator("shop-app >> .menu-btn");
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();

    const drawerDialog = page.locator("shop-app >> shop-drawer >> dialog");
    await expect(drawerDialog).toBeVisible();

    // Navigate via drawer link -> closes drawer and loads Ladies Outerwear.
    await page
      .locator('shop-app >> shop-drawer a[href="/list/ladies_outerwear"]')
      .click();
    await expect(page).toHaveURL(/\/list\/ladies_outerwear$/);
    await expect(drawerDialog).toBeHidden();
    await expect(page.locator("shop-app >> shop-list >> header h1")).toHaveText(
      "Ladies Outerwear",
    );

    // Open a detail item on mobile -> menu hidden, back button visible, CTA fixed-bottom 64px.
    await page.locator("shop-app >> shop-list >> ul.grid li a").first().click();
    await expect(page).toHaveURL(/\/detail\/ladies_outerwear\//);
    await expect(page.locator("shop-app >> .back-btn")).toBeVisible();
    await expect(menuBtn).toBeHidden();

    const addBtnHost = page.locator(
      "shop-app >> shop-detail >> .detail shop-button[responsive]",
    );
    const addBtn = addBtnHost.locator("button");
    await expect(addBtn).toBeVisible();
    const ctaGeometry = await addBtnHost.evaluate((hostEl) => {
      const btnEl = hostEl.querySelector("button")!;
      const hostStyle = window.getComputedStyle(hostEl);
      const btnRect = btnEl.getBoundingClientRect();
      return {
        position: hostStyle.position,
        bottom: hostStyle.bottom,
        height: Math.round(btnRect.height),
        width: Math.round(btnRect.width),
        rectBottom: Math.round(btnRect.bottom),
      };
    });
    expect(ctaGeometry).toEqual({
      position: "fixed",
      bottom: "0px",
      height: 64,
      width: 375,
      rectBottom: 812,
    });

    // Add to Cart -> mobile bottom-sheet <shop-cart-modal>.
    await addBtn.click();
    const modalDialog = page.locator("shop-app >> shop-cart-modal >> dialog");
    await expect(modalDialog).toBeVisible();
    await expect
      .poll(() =>
        modalDialog.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return {
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            bottom: Math.round(rect.bottom),
          };
        }),
      )
      .toEqual({ left: 0, right: 375, bottom: 812 });

    // Navigate to Cart and verify 360x640 narrow stacked cart-item layout with zero overflow.
    await modalDialog.locator("#viewCartAnchor").click();
    await expect(page).toHaveURL(/\/cart$/);

    await page.setViewportSize({ width: 360, height: 640 });
    await expect(
      page.locator("shop-app >> shop-cart >> shop-cart-item >> .detail"),
    ).toBeVisible();
    const narrowLayout = await page.evaluate(() => {
      const app = document.querySelector("shop-app");
      const cart = app?.shadowRoot?.querySelector("shop-cart");
      const cartItem = cart?.shadowRoot?.querySelector("shop-cart-item");
      const detail = cartItem?.shadowRoot?.querySelector(".detail");
      const detailStyle = detail ? window.getComputedStyle(detail) : null;
      return {
        flexDirection: detailStyle?.flexDirection ?? "",
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    expect(narrowLayout.flexDirection).toBe("column");
    expect(narrowLayout.scrollWidth).toBeLessThanOrEqual(
      narrowLayout.clientWidth,
    );

    // Verify back button on detail returns to list cleanly.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/detail/ladies_outerwear/Ladies+Modern+Stretch+Full+Zip", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.locator("shop-app >> .back-btn")).toBeVisible();
    await page.locator("shop-app >> .back-btn").click();
    await expect(page).toHaveURL(/\/list\/ladies_outerwear$/);

    expect(guards.consoleErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);
  });

  test("404 & invalid category handling plus keyboard-only Tab/Enter/Escape navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const guards = await attachErrorGuards(page);

    // Unknown route -> <shop-404-warning>
    await page.goto("/nonexistent", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app >> shop-404-warning >> h1")).toHaveText(
      "Sorry, we couldn't find that page",
    );
    await page.locator('shop-app >> shop-404-warning >> a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);

    // Invalid category route -> <shop-404-warning>
    await page.goto("/list/does_not_exist", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app >> shop-404-warning >> h1")).toHaveText(
      "Sorry, we couldn't find that page",
    );

    // Keyboard-only desktop flow: focus tab via Tab, activate with Enter.
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('shop-app >> shop-tabs >> a[href="/list/mens_outerwear"]'),
    ).toBeVisible();

    let focusedMensOuterwear = false;
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press("Tab");
      const info = await getDeepActiveElementInfo(page);
      if (info.href === "/list/mens_outerwear") {
        focusedMensOuterwear = true;
        break;
      }
    }
    expect(focusedMensOuterwear).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/list\/mens_outerwear$/);

    // Keyboard Escape dismisses <shop-cart-modal>.
    await page.goto("/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip", {
      waitUntil: "domcontentloaded",
    });
    const addBtn = page.locator(
      "shop-app >> shop-detail >> .detail shop-button button",
    );
    await addBtn.focus();
    await page.keyboard.press("Enter");
    const cartDialog = page.locator("shop-app >> shop-cart-modal >> dialog");
    await expect(cartDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cartDialog).toBeHidden();

    // Keyboard Enter + Escape on mobile <shop-drawer>.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const menuBtn = page.locator("shop-app >> .menu-btn");
    await expect(menuBtn).toBeVisible();
    await menuBtn.focus();
    await page.keyboard.press("Enter");
    const drawerDialog = page.locator("shop-app >> shop-drawer >> dialog");
    await expect(drawerDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawerDialog).toBeHidden();

    expect(guards.consoleErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);
  });

  test("WCAG 2.1 AA axe-core scans report 0 critical and 0 serious violations across all desktop/mobile views and overlays", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Desktop Home
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('shop-app >> shop-tabs >> a[href="/list/mens_outerwear"]'),
    ).toBeVisible();
    await expectZeroCriticalOrSeriousA11yViolations(page, "Desktop Home");

    // 2. Desktop List
    await page.goto("/list/mens_outerwear", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app >> shop-list >> header h1")).toHaveText(
      "Men's Outerwear",
    );
    await expectZeroCriticalOrSeriousA11yViolations(page, "Desktop List");

    // 3. Desktop Detail + Open Cart Modal
    await page.goto("/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.locator("shop-app >> shop-detail >> .detail h1"),
    ).toHaveText("Men's Tech Shell Full-Zip");
    // Wait for `.detail[has-content]` opacity fade-in transition to settle before contrast audit.
    await expect
      .poll(() =>
        page
          .locator("shop-app >> shop-detail >> .detail")
          .evaluate((el) => window.getComputedStyle(el).opacity),
      )
      .toBe("1");
    await expectZeroCriticalOrSeriousA11yViolations(page, "Desktop Detail");

    await page
      .locator("shop-app >> shop-detail >> .detail shop-button button")
      .click();
    await expect(
      page.locator("shop-app >> shop-cart-modal >> dialog"),
    ).toBeVisible();
    await expectZeroCriticalOrSeriousA11yViolations(
      page,
      "Desktop Cart Modal (open)",
    );

    // 4. Desktop Cart (populated)
    await page
      .locator("shop-app >> shop-cart-modal >> dialog >> #viewCartAnchor")
      .click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.locator("shop-app >> shop-cart >> header h1")).toHaveText(
      "Your Cart",
    );
    await expectZeroCriticalOrSeriousA11yViolations(
      page,
      "Desktop Cart (populated)",
    );

    // 5. Desktop Checkout (default + validation errors + billing expanded)
    await page.locator('shop-app >> shop-cart >> a[href="/checkout"]').click();
    await expect(page).toHaveURL(/\/checkout$/);
    await expect(
      page.locator('shop-app >> shop-checkout >> div[state="init"] header h1'),
    ).toHaveText("Checkout");
    await expectZeroCriticalOrSeriousA11yViolations(
      page,
      "Desktop Checkout (default)",
    );

    await page.locator("shop-app >> shop-checkout >> #setBilling").check();
    await page
      .locator('shop-app >> shop-checkout >> #submitBox button[type="submit"]')
      .click();
    await expect(
      page.locator("shop-app >> shop-checkout >> #accountEmail"),
    ).toHaveAttribute("aria-invalid", "true");
    // Wait for floating invalid label `0.15s` opacity transition to settle before contrast audit.
    await expect
      .poll(() =>
        page
          .locator("shop-app >> shop-checkout >> #billAddressLabel")
          .evaluate((el) => window.getComputedStyle(el).opacity),
      )
      .toBe("1");
    await expectZeroCriticalOrSeriousA11yViolations(
      page,
      "Desktop Checkout (validation errors + billing)",
    );

    // 6. Desktop 404
    await page.goto("/nonexistent", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app >> shop-404-warning >> h1")).toHaveText(
      "Sorry, we couldn't find that page",
    );
    await expectZeroCriticalOrSeriousA11yViolations(page, "Desktop 404");

    // 7. Mobile Home + Open Drawer (375x812)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app >> .menu-btn")).toBeVisible();
    await expectZeroCriticalOrSeriousA11yViolations(page, "Mobile Home");

    await page.locator("shop-app >> .menu-btn").click();
    await expect(
      page.locator("shop-app >> shop-drawer >> dialog"),
    ).toBeVisible();
    await expectZeroCriticalOrSeriousA11yViolations(
      page,
      "Mobile Drawer (open)",
    );
    await page.keyboard.press("Escape");
    await expect(
      page.locator("shop-app >> shop-drawer >> dialog"),
    ).toBeHidden();

    // 8. Mobile Detail + Open Bottom-Sheet Cart Modal
    await page.goto("/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.locator("shop-app >> shop-detail >> .detail h1"),
    ).toHaveText("Men's Tech Shell Full-Zip");
    await expect
      .poll(() =>
        page
          .locator("shop-app >> shop-detail >> .detail")
          .evaluate((el) => window.getComputedStyle(el).opacity),
      )
      .toBe("1");
    await page
      .locator("shop-app >> shop-detail >> .detail shop-button button")
      .click();
    await expect(
      page.locator("shop-app >> shop-cart-modal >> dialog"),
    ).toBeVisible();
    await expectZeroCriticalOrSeriousA11yViolations(
      page,
      "Mobile Cart Modal (open)",
    );

    // 9. Narrow Mobile Cart (360x640, populated)
    await page
      .locator("shop-app >> shop-cart-modal >> dialog >> #viewCartAnchor")
      .click();
    await page.setViewportSize({ width: 360, height: 640 });
    await expect(page.locator("shop-app >> shop-cart >> header h1")).toHaveText(
      "Your Cart",
    );
    await expectZeroCriticalOrSeriousA11yViolations(
      page,
      "Mobile 360px Cart (populated)",
    );
  });

  test("renders Lit and Stormvault Networks footer attribution, exact links, 68px layout height, focus-visible states, 200% zoom reflow, forced-colors outline, and WCAG 2.1 AA compliance", async ({
    page,
  }) => {
    const guards = await attachErrorGuards(page);

    for (const viewport of [
      { width: 1280, height: 800, label: "Desktop 1280px" },
      { width: 360, height: 640, label: "Mobile 360px" },
      { width: 320, height: 568, label: "Mobile 320px (WCAG 1.4.10 Reflow)" },
    ]) {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.locator("shop-app")).not.toHaveAttribute(
        "unresolved",
        "",
      );

      const footer = page.locator("shop-app >> footer");
      await expect(footer).toBeVisible();

      const footerLinks = footer.locator("> a");
      await expect(footerLinks).toHaveCount(2);
      await expect(footerLinks.nth(0)).toHaveText("Lit");
      await expect(footerLinks.nth(0)).toHaveAttribute(
        "href",
        "https://lit.dev/",
      );
      await expect(footerLinks.nth(1)).toHaveText("Stormvault Networks");
      await expect(footerLinks.nth(1)).toHaveAttribute(
        "href",
        "https://www.stormvault.net",
      );

      const metrics = await footer.evaluate((el) => {
        const demoLabel = el.querySelector(".demo-label");
        const links = Array.from(el.querySelectorAll("a"));
        const attributionText = Array.from(el.childNodes)
          .filter((node) => node !== demoLabel)
          .map((node) => node.textContent ?? "")
          .join("")
          .replace(/\s+/g, " ")
          .trim();
        return {
          height: el.getBoundingClientRect().height,
          footerColor: getComputedStyle(el).color,
          linkColors: links.map((a) => getComputedStyle(a).color),
          linkDecorations: links.map(
            (a) => getComputedStyle(a).textDecorationLine,
          ),
          attributionText,
          fullText: el.textContent ?? "",
          demoLabelText: demoLabel?.textContent?.trim() ?? "",
          horizOverflow:
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        };
      });

      expect(metrics.attributionText, viewport.label).toBe(
        "Made with Lit by Stormvault Networks",
      );
      expect(metrics.demoLabelText, viewport.label).toBe("Demo Only");
      expect(metrics.fullText, viewport.label).not.toContain("Polymer");
      expect(metrics.height, viewport.label).toBe(68);
      expect(metrics.footerColor, viewport.label).toBe("rgb(117, 117, 117)");
      expect(metrics.linkColors, viewport.label).toEqual([
        "rgb(117, 117, 117)",
        "rgb(117, 117, 117)",
      ]);
      for (const deco of metrics.linkDecorations) {
        expect(deco, viewport.label).toContain("underline");
      }
      expect(metrics.horizOverflow, viewport.label).toBeLessThanOrEqual(0);
      await expectZeroCriticalOrSeriousA11yViolations(
        page,
        `Footer (${viewport.label})`,
      );
    }

    // Keyboard Tab navigation triggers :focus-visible color transition and keeps native focus ring.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("shop-app")).not.toHaveAttribute(
      "unresolved",
      "",
    );
    await page.locator("shop-app >> shop-home >> shop-button a").last().focus();

    for (const expectedHref of [
      "https://lit.dev/",
      "https://www.stormvault.net",
    ]) {
      await page.keyboard.press("Tab");
      const active = await getDeepActiveElementInfo(page);
      expect(active.tagName).toBe("a");
      expect(active.href).toBe(expectedHref);
      const focusStyles = await page
        .locator(`shop-app >> footer > a[href="${expectedHref}"]`)
        .evaluate((el) => {
          const cs = getComputedStyle(el);
          return {
            matchesFocusVisible: el.matches(":focus-visible"),
            color: cs.color,
            outlineStyle: cs.outlineStyle,
          };
        });
      expect(focusStyles.matchesFocusVisible, expectedHref).toBe(true);
      expect(focusStyles.color, expectedHref).toBe("rgb(32, 32, 32)");
      expect(focusStyles.outlineStyle, expectedHref).not.toBe("none");
    }

    // WCAG 1.4.4 Resize Text: 200% text zoom (26px) on 360px Home and 1280px Detail without overlap or line collision.
    await page.setViewportSize({ width: 360, height: 640 });
    await page.evaluate(() => {
      document.body.style.fontSize = "26px";
    });
    const mobileZoomMetrics = await page.evaluate(() => {
      const app = document.querySelector("shop-app")!;
      const root = app.shadowRoot!;
      const footer = root.querySelector<HTMLElement>("footer")!;
      const home = root.querySelector<HTMLElement>("shop-home")!;
      const demoLabel = root.querySelector<HTMLElement>(".demo-label")!;
      const links = Array.from(footer.querySelectorAll("a"));
      let maxHomeChildBottom = 0;
      for (const child of home.shadowRoot!.querySelectorAll<HTMLElement>("*")) {
        const rect = child.getBoundingClientRect();
        if (rect.height > 0 && rect.bottom > maxHomeChildBottom) {
          maxHomeChildBottom = rect.bottom;
        }
      }
      const lineRects = links.flatMap((link) =>
        Array.from(link.getClientRects()),
      );
      const rows = Array.from(
        new Map(lineRects.map((rect) => [Math.round(rect.top), rect])).values(),
      ).sort((a, b) => a.top - b.top);
      let maxLineOverlap = 0;
      for (let i = 1; i < rows.length; i += 1) {
        maxLineOverlap = Math.max(
          maxLineOverlap,
          rows[i - 1]!.bottom - rows[i]!.top,
        );
      }
      return {
        lineHeight: Number.parseFloat(getComputedStyle(footer).lineHeight),
        footerTop: footer.getBoundingClientRect().top,
        maxHomeChildBottom,
        maxLineOverlap,
        demoOverflowX: demoLabel.scrollWidth - demoLabel.clientWidth,
        horizOverflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });
    expect(mobileZoomMetrics.lineHeight).toBeGreaterThan(26);
    expect(mobileZoomMetrics.footerTop).toBeGreaterThanOrEqual(
      mobileZoomMetrics.maxHomeChildBottom,
    );
    expect(mobileZoomMetrics.maxLineOverlap).toBeLessThanOrEqual(0);
    expect(mobileZoomMetrics.demoOverflowX).toBeLessThanOrEqual(0);
    expect(mobileZoomMetrics.horizOverflow).toBeLessThanOrEqual(0);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.locator("shop-app >> shop-detail >> .detail h1"),
    ).toHaveText("Men's Tech Shell Full-Zip");
    await page.evaluate(() => {
      document.body.style.fontSize = "26px";
    });
    const detailZoomMetrics = await page.evaluate(() => {
      const app = document.querySelector("shop-app")!;
      const root = app.shadowRoot!;
      const footer = root.querySelector<HTMLElement>("footer")!;
      const addToCart = root
        .querySelector("shop-detail")!
        .shadowRoot!.querySelector<HTMLElement>(".detail shop-button button")!;
      return {
        footerTop: footer.getBoundingClientRect().top,
        addToCartBottom: addToCart.getBoundingClientRect().bottom,
        horizOverflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });
    expect(detailZoomMetrics.footerTop).toBeGreaterThan(
      detailZoomMetrics.addToCartBottom,
    );
    expect(detailZoomMetrics.horizOverflow).toBeLessThanOrEqual(0);

    // Forced Colors Mode preserves link underlines and renders a visible .demo-label outline boundary.
    await page.emulateMedia({ forcedColors: "active" });
    try {
      const forcedColorsMetrics = await page
        .locator("shop-app >> footer")
        .evaluate((el) => {
          const demoLabel = el.querySelector<HTMLElement>(".demo-label")!;
          const links = Array.from(el.querySelectorAll("a"));
          return {
            demoOutlineStyle: getComputedStyle(demoLabel).outlineStyle,
            linkDecorations: links.map(
              (a) => getComputedStyle(a).textDecorationLine,
            ),
          };
        });
      expect(forcedColorsMetrics.demoOutlineStyle).not.toBe("none");
      for (const deco of forcedColorsMetrics.linkDecorations) {
        expect(deco).toContain("underline");
      }
    } finally {
      await page.emulateMedia({ forcedColors: "none" });
    }

    expect(guards.consoleErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(await guards.getCspViolations()).toEqual([]);
  });
});
