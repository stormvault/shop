import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-app";
import type { ShopApp } from "../src/shop-app";
import { SHOP_CART_STORAGE_KEY } from "../src/shop-cart-data";
import type { ShopCartModal } from "../src/shop-cart-modal";
import { resetCategoryDataCache } from "../src/shop-category-data";
import type { ShopDrawer } from "../src/shop-drawer";
import type { ShopSnackbar } from "../src/shop-snackbar";
import type { ShopItem } from "../src/types";

const SAMPLE_ITEM: ShopItem = {
  name: "Men+s+Tech+Shell+Full-Zip",
  title: "Men's Tech Shell Full-Zip",
  category: "mens_outerwear",
  price: 50.2,
  description: "Technical shell jacket.",
  image: "/data/images/10-15068B.jpg",
  largeImage: "/data/images/10-15068A.jpg",
};

describe("shop-app shell integration", () => {
  let initialUrl: string;
  let initialTitle: string;
  let baseEl: HTMLBaseElement | null = null;
  let app: ShopApp;

  beforeEach(async () => {
    initialUrl =
      window.location.pathname + window.location.search + window.location.hash;
    initialTitle = document.title;
    if (!document.head.querySelector("base")) {
      baseEl = document.createElement("base");
      baseEl.href = "/";
      document.head.prepend(baseEl);
    }
    window.localStorage.clear();
    resetCategoryDataCache();
    window.history.replaceState(null, "", "/");
    document.body.style.margin = "0";
    document.body.style.fontFamily = "Roboto, Noto, sans-serif";
    document.body.style.fontSize = "13px";
    document.body.style.lineHeight = "1.5";
    await page.viewport(1280, 800);
  });

  afterEach(async () => {
    app?.remove();
    baseEl?.remove();
    baseEl = null;
    document.body.innerHTML = "";
    window.localStorage.clear();
    resetCategoryDataCache();
    window.history.replaceState(null, "", initialUrl);
    document.title = initialTitle;
    vi.restoreAllMocks();
    await page.viewport(1280, 800);
  });

  async function mountApp(path = "/"): Promise<ShopApp> {
    window.history.replaceState(null, "", path);
    const el = document.createElement("shop-app") as ShopApp;
    el.setAttribute("unresolved", "");
    document.body.appendChild(el);
    app = el;
    await el.updateComplete;
    await vi.waitFor(() => expect(el.loadComplete).toBe(true), {
      timeout: 3000,
    });
    await el.updateComplete;
    return el;
  }

  it("removes unresolved, hydrates categories, loads lazy-resources, renders desktop tabs & footer, and updates document.title & OG/Twitter metadata across routes", async () => {
    const el = await mountApp("/");
    const root = el.shadowRoot!;

    expect(el.hasAttribute("unresolved")).toBe(false);
    expect(el.page).toBe("home");
    expect(el.categories.length).toBe(4);
    expect(customElements.get("shop-tabs")).toBeDefined();
    expect(customElements.get("shop-drawer")).toBeDefined();

    // Desktop header, tabs, and footer baseline checks
    const header = root.querySelector("#header")!;
    expect(header.getBoundingClientRect().height).toBe(130);
    const tabs = root.querySelectorAll("shop-tab");
    expect(tabs.length).toBe(4);

    const footer = root.querySelector("footer")!;
    expect(footer.getBoundingClientRect().height).toBe(68);
    const footerLinks = Array.from(
      root.querySelectorAll<HTMLAnchorElement>("footer > a"),
    );
    expect(footerLinks).toHaveLength(2);
    expect(footerLinks[0]!.textContent).toBe("Lit");
    expect(footerLinks[0]!.getAttribute("href")).toBe("https://lit.dev/");
    expect(footerLinks[1]!.textContent).toBe("Stormvault Networks");
    expect(footerLinks[1]!.getAttribute("href")).toBe(
      "https://www.stormvault.net",
    );
    const demoLabel = root.querySelector<HTMLElement>(".demo-label")!;
    const footerAttributionText = Array.from(footer.childNodes)
      .filter((node) => node !== demoLabel)
      .map((node) => node.textContent ?? "")
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    expect(footerAttributionText).toBe("Made with Lit by Stormvault Networks");
    expect(footer.textContent).not.toContain("Polymer");
    expect(getComputedStyle(footer).color).toBe("rgb(117, 117, 117)");
    for (const link of footerLinks) {
      expect(getComputedStyle(link).color).toBe("rgb(117, 117, 117)");
      expect(getComputedStyle(link).textDecorationLine).toContain("underline");
    }
    expect(demoLabel.getBoundingClientRect().width).toBe(120);
    expect(demoLabel.getBoundingClientRect().height).toBe(36);

    // Verify title, meta tags, and debounced assertive announcer for Home
    expect(document.title).toBe("Home - SHOP");
    expect(
      document
        .querySelector('meta[property="og:title"]')
        ?.getAttribute("content"),
    ).toBe("Home");
    expect(
      document
        .querySelector('meta[property="twitter:title"]')
        ?.getAttribute("content"),
    ).toBe("Home");

    const announcer = root.querySelector(".announcer")!;
    await vi.waitFor(() => expect(announcer.textContent).toBe("Home, loaded"));

    // Navigate to /list/mens_outerwear -> loads lazy shop-list chunk & updates title/meta
    el.navigate("/list/mens_outerwear");
    await vi.waitFor(
      () => {
        expect(customElements.get("shop-list")).toBeDefined();
        expect(document.title).toBe("Men's Outerwear - SHOP");
      },
      { timeout: 3000 },
    );
    expect(el.page).toBe("list");
    expect(el.categoryName).toBe("mens_outerwear");
    expect(
      document
        .querySelector('meta[property="og:title"]')
        ?.getAttribute("content"),
    ).toBe("Men's Outerwear");

    // Navigate to /detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip -> shows back button & loads shop-detail
    el.navigate("/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip");
    await vi.waitFor(
      () => {
        expect(customElements.get("shop-detail")).toBeDefined();
        expect(document.title).toBe("Men's Tech Shell Full-Zip - SHOP");
      },
      { timeout: 3000 },
    );
    expect(el.page).toBe("detail");
    const backBtn = root.querySelector<HTMLElement>(".back-btn")!;
    expect(getComputedStyle(backBtn).display).not.toBe("none");
    expect(backBtn.getAttribute("href")).toBe("/list/mens_outerwear");
    expect(backBtn.getBoundingClientRect().width).toBe(40);
    expect(backBtn.getBoundingClientRect().height).toBe(40);

    // Navigate to /cart and /checkout
    el.navigate("/cart");
    await vi.waitFor(() => {
      expect(customElements.get("shop-cart")).toBeDefined();
      expect(document.title).toBe("Your cart - SHOP");
    });
    expect(el.page).toBe("cart");

    el.navigate("/checkout");
    await vi.waitFor(() => {
      expect(customElements.get("shop-checkout")).toBeDefined();
      expect(document.title).toBe("Checkout - SHOP");
    });
    expect(el.page).toBe("checkout");

    // Verify checkout /checkout/success route sync and clean reset on returning to /checkout
    const checkoutEl = root.querySelector("shop-checkout") as HTMLElement & {
      state: string;
      handleResponse: (res: {
        success?: number;
        successMessage?: string;
      }) => void;
      updateComplete: Promise<boolean>;
    };
    checkoutEl.handleResponse({
      success: 1,
      successMessage: "Demo checkout process complete.",
    });
    await checkoutEl.updateComplete;
    expect(window.location.pathname).toBe("/checkout/success");
    expect(checkoutEl.state).toBe("success");

    el.navigate("/checkout");
    await el.updateComplete;
    await checkoutEl.updateComplete;
    expect(window.location.pathname).toBe("/checkout");
    expect(checkoutEl.state).toBe("init");

    // Unknown route -> 404
    el.navigate("/nonexistent");
    await vi.waitFor(() => expect(el.page).toBe("404"));
    expect(
      root.querySelector("shop-404-warning")!.hasAttribute("visible"),
    ).toBe(true);

    // Invalid category on /list/bad -> show-invalid-url-warning -> 404
    el.navigate("/list/does-not-exist");
    await vi.waitFor(() => expect(el.page).toBe("404"), { timeout: 3000 });
  });

  it("handles add/set/clear cart events, opens cart modal, updates badge, and hydrates persisted localStorage on direct /cart load", async () => {
    const el = await mountApp(
      "/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip",
    );
    const root = el.shadowRoot!;

    el.dispatchEvent(
      new CustomEvent("add-cart-item", {
        bubbles: true,
        composed: true,
        detail: { item: SAMPLE_ITEM, quantity: 2, size: "M" },
      }),
    );
    await el.updateComplete;

    expect(el.numItems).toBe(2);
    expect(el.total).toBeCloseTo(100.4, 2);
    const badge = root.querySelector<HTMLElement>(".cart-badge")!;
    expect(badge.hidden).toBe(false);
    expect(badge.textContent?.trim()).toBe("2");

    const modal = root.querySelector<ShopCartModal>("shop-cart-modal")!;
    expect(modal).not.toBeNull();
    expect(modal.opened).toBe(true);
    await modal.close();

    // Verify localStorage persistence
    const stored = JSON.parse(
      window.localStorage.getItem(SHOP_CART_STORAGE_KEY) ?? "[]",
    ) as Array<{ quantity: number; size: string }>;
    expect(stored.length).toBe(1);
    expect(stored[0]!.quantity).toBe(2);

    // set-cart-item updates quantity and announces
    el.dispatchEvent(
      new CustomEvent("set-cart-item", {
        bubbles: true,
        composed: true,
        detail: { item: SAMPLE_ITEM, quantity: 3, size: "M" },
      }),
    );
    await el.updateComplete;
    expect(el.numItems).toBe(3);

    // Remount directly on /cart to verify immediate localStorage hydration
    el.remove();
    const freshApp = await mountApp("/cart");
    expect(freshApp.numItems).toBe(3);
    expect(freshApp.cart.length).toBe(1);

    // clear-cart empties store and hides badge
    freshApp.dispatchEvent(
      new CustomEvent("clear-cart", { bubbles: true, composed: true }),
    );
    await freshApp.updateComplete;
    expect(freshApp.numItems).toBe(0);
    expect(
      freshApp.shadowRoot!.querySelector<HTMLElement>(".cart-badge")!.hidden,
    ).toBe(true);
  });

  it("saves and restores per-category list scroll position silently and resets when switching categories", async () => {
    const el = await mountApp("/list/mens_outerwear");
    await vi.waitFor(
      () => expect(document.title).toBe("Men's Outerwear - SHOP"),
      { timeout: 3000 },
    );

    // Ensure enough vertical height to scroll to 350px
    const tallSpacer = document.createElement("div");
    tallSpacer.style.height = "2500px";
    document.body.appendChild(tallSpacer);

    window.scrollTo({ top: 350, behavior: "instant" });
    expect(Math.round(window.scrollY)).toBe(350);

    // Leave list -> detail resets scroll to 0
    el.navigate("/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip");
    await vi.waitFor(
      () => expect(document.title).toBe("Men's Tech Shell Full-Zip - SHOP"),
      { timeout: 3000 },
    );
    expect(Math.round(window.scrollY)).toBe(0);

    // Return to same list category -> restores saved 350px scroll position
    el.navigate("/list/mens_outerwear");
    await vi.waitFor(() => expect(Math.round(window.scrollY)).toBe(350), {
      timeout: 3000,
    });

    // Switch to a different category -> resets scroll to 0
    el.navigate("/list/ladies_outerwear");
    await vi.waitFor(
      () => {
        expect(document.title).toBe("Ladies Outerwear - SHOP");
        expect(Math.round(window.scrollY)).toBe(0);
      },
      { timeout: 3000 },
    );

    tallSpacer.remove();
  });

  it("switches between desktop tabs and mobile drawer and shows offline/online snackbar notifications", async () => {
    await page.viewport(375, 812);
    const el = await mountApp("/list/mens_outerwear");
    const root = el.shadowRoot!;

    expect(el.smallScreen).toBe(true);
    expect(root.querySelector("shop-tabs")).toBeNull();

    const menuBtn = root.querySelector<HTMLElement>(".menu-btn")!;
    expect(getComputedStyle(menuBtn).display).toBe("block");

    // Open mobile drawer via menu button
    menuBtn.click();
    await el.updateComplete;
    const drawer = root.querySelector<ShopDrawer>("shop-drawer")!;
    expect(drawer).not.toBeNull();
    expect(drawer.opened).toBe(true);

    // Active category link has aria-current="page"
    await vi.waitFor(() =>
      expect(
        root
          .querySelector('.drawer-list a[href="/list/mens_outerwear"]')
          ?.getAttribute("aria-current"),
      ).toBe("page"),
    );

    // Navigating closes mobile drawer automatically
    el.navigate("/cart");
    await el.updateComplete;
    expect(el.drawerOpened).toBe(false);

    // Simulate offline -> online transitions opening <shop-snackbar>
    let onlineFlag = false;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => onlineFlag);
    window.dispatchEvent(new Event("offline"));
    await el.updateComplete;

    const snackbar = root.querySelector<ShopSnackbar>("shop-snackbar")!;
    expect(snackbar).not.toBeNull();
    expect(snackbar.opened).toBe(true);
    expect(snackbar.textContent).toBe("You are offline");

    onlineFlag = true;
    window.dispatchEvent(new Event("online"));
    await el.updateComplete;
    expect(snackbar.opened).toBe(true);
    expect(snackbar.textContent).toBe("You are online");
    snackbar.close();
  });

  it("keeps 68px single-line footer layout on narrow 360px and 320px mobile viewports and does not SPA-intercept external footer links", async () => {
    await page.viewport(360, 640);
    const el = await mountApp("/");
    const root = el.shadowRoot!;

    const footer = root.querySelector("footer")!;
    expect(footer.getBoundingClientRect().height).toBe(68);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );

    const footerLinks = Array.from(
      root.querySelectorAll<HTMLAnchorElement>("footer > a"),
    );
    expect(footerLinks.map((a) => a.getAttribute("href"))).toEqual([
      "https://lit.dev/",
      "https://www.stormvault.net",
    ]);

    // Verify ShopRouter does not call preventDefault() on external footer anchors.
    const interceptedStates: boolean[] = [];
    const guardExternalNav = (event: MouseEvent) => {
      interceptedStates.push(event.defaultPrevented);
      event.preventDefault();
    };
    window.addEventListener("click", guardExternalNav);
    try {
      for (const link of footerLinks) {
        link.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            composed: true,
            cancelable: true,
            button: 0,
          }),
        );
      }
    } finally {
      window.removeEventListener("click", guardExternalNav);
    }
    expect(interceptedStates).toEqual([false, false]);
    expect(el.page).toBe("home");
    expect(window.location.pathname).toBe("/");

    // WCAG 1.4.10 Reflow minimum width (320px) stays single-line with zero horizontal overflow.
    await page.viewport(320, 568);
    await el.updateComplete;
    expect(footer.getBoundingClientRect().height).toBe(68);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  });

  it("reflows footer cleanly at 200% text zoom on 360px mobile without colliding lines or overlapping page content", async () => {
    await page.viewport(360, 640);
    document.body.style.fontSize = "26px";
    const el = await mountApp("/");
    const root = el.shadowRoot!;

    const footer = root.querySelector<HTMLElement>("footer")!;
    const home = root.querySelector<HTMLElement>("shop-home")!;
    const demoLabel = root.querySelector<HTMLElement>(".demo-label")!;
    const footerLinks = Array.from(
      root.querySelectorAll<HTMLAnchorElement>("footer > a"),
    );

    // Unitless line-height scales proportionally above the 26px zoomed font size.
    const computedLineHeight = Number.parseFloat(
      getComputedStyle(footer).lineHeight,
    );
    expect(computedLineHeight).toBeGreaterThan(26);

    // Footer sits below all visible Home content (e.g. SHOP NOW buttons) with zero overlap.
    const footerRect = footer.getBoundingClientRect();
    let maxHomeChildBottom = 0;
    for (const child of home.shadowRoot!.querySelectorAll<HTMLElement>("*")) {
      const rect = child.getBoundingClientRect();
      if (rect.height > 0 && rect.bottom > maxHomeChildBottom) {
        maxHomeChildBottom = rect.bottom;
      }
    }
    expect(footerRect.top).toBeGreaterThanOrEqual(maxHomeChildBottom);

    // Wrapped attribution lines do not vertically overlap each other.
    const lineRects = footerLinks.flatMap((link) =>
      Array.from(link.getClientRects()),
    );
    const distinctRows = Array.from(
      new Map(lineRects.map((rect) => [Math.round(rect.top), rect])).values(),
    ).sort((a, b) => a.top - b.top);
    for (let i = 1; i < distinctRows.length; i += 1) {
      expect(distinctRows[i]!.top).toBeGreaterThanOrEqual(
        distinctRows[i - 1]!.bottom,
      );
    }

    // Demo Only badge expands intrinsically to keep text readable without horizontal overflow.
    expect(demoLabel.scrollWidth).toBeLessThanOrEqual(demoLabel.clientWidth);
    expect(demoLabel.getBoundingClientRect().width).toBeGreaterThan(120);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  });
});
