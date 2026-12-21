import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ShopRouter,
  parseShopRoute,
  type ParsedShopRoute,
} from "../src/utils/router";

describe("parseShopRoute and ShopRouter", () => {
  let initialUrl: string;
  let router: ShopRouter | null = null;
  let stage: HTMLDivElement;

  beforeEach(() => {
    initialUrl =
      window.location.pathname + window.location.search + window.location.hash;
    window.history.replaceState(null, "", "/");
    stage = document.createElement("div");
    document.body.appendChild(stage);
  });

  afterEach(() => {
    router?.stop();
    router = null;
    stage.remove();
    window.history.replaceState(null, "", initialUrl);
  });

  it("parses all valid SHOP routes and maps unknown or malformed paths to 404", () => {
    expect(parseShopRoute("/")).toEqual({
      page: "home",
      pathname: "/",
      categoryName: "",
      itemName: "",
      checkoutState: "",
    });
    expect(parseShopRoute("/index.html").page).toBe("home");

    expect(parseShopRoute("/list/mens_outerwear")).toEqual({
      page: "list",
      pathname: "/list/mens_outerwear",
      categoryName: "mens_outerwear",
      itemName: "",
      checkoutState: "",
    });

    expect(
      parseShopRoute("/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip"),
    ).toEqual({
      page: "detail",
      pathname: "/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip",
      categoryName: "mens_outerwear",
      itemName: "Men+s+Tech+Shell+Full-Zip",
      checkoutState: "",
    });

    expect(parseShopRoute("/cart").page).toBe("cart");
    expect(parseShopRoute("/checkout")).toEqual({
      page: "checkout",
      pathname: "/checkout",
      categoryName: "",
      itemName: "",
      checkoutState: "",
    });
    expect(parseShopRoute("/checkout/success")).toEqual({
      page: "checkout",
      pathname: "/checkout/success",
      categoryName: "",
      itemName: "",
      checkoutState: "success",
    });
    expect(parseShopRoute("/checkout/error").checkoutState).toBe("error");

    // 404 / malformed routes
    expect(parseShopRoute("/unknown").page).toBe("404");
    expect(parseShopRoute("/list").page).toBe("404");
    expect(parseShopRoute("/list/mens_outerwear/extra").page).toBe("404");
    expect(parseShopRoute("/detail/mens_outerwear").page).toBe("404");
    expect(parseShopRoute("/detail/a/b/c").page).toBe("404");
    expect(parseShopRoute("/cart/extra").page).toBe("404");
    expect(parseShopRoute("/checkout/success/extra").page).toBe("404");
    expect(parseShopRoute("/list/%E0%A4%A").page).toBe("404");
  });

  it("handles navigate(), replaceState, and popstate events", () => {
    const routes: ParsedShopRoute[] = [];
    router = new ShopRouter((route) => routes.push(route));
    router.start();

    expect(routes.at(-1)?.page).toBe("home");

    router.navigate("/list/ladies_outerwear");
    expect(window.location.pathname).toBe("/list/ladies_outerwear");
    expect(routes.at(-1)).toMatchObject({
      page: "list",
      categoryName: "ladies_outerwear",
    });

    const historyLenBeforeReplace = window.history.length;
    router.navigate("/checkout/success", { replace: true });
    expect(window.location.pathname).toBe("/checkout/success");
    expect(window.history.length).toBe(historyLenBeforeReplace);
    expect(routes.at(-1)).toMatchObject({
      page: "checkout",
      checkoutState: "success",
    });

    // Simulate popstate back to /cart
    window.history.replaceState(null, "", "/cart");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(routes.at(-1)?.page).toBe("cart");
  });

  it("intercepts same-origin Shadow DOM <a> clicks via composedPath() and ignores modified, external, download, target, mailto, and hash links", () => {
    const onRoute = vi.fn();
    router = new ShopRouter(onRoute, stage);
    router.start();
    onRoute.mockClear();

    // Nested Shadow DOM link (like <shop-tab><a href="/list/mens_tshirts"> or <shop-list-item>)
    const shadowHost = document.createElement("div");
    const shadow = shadowHost.attachShadow({ mode: "open" });
    shadow.innerHTML = `<a href="/list/mens_tshirts"><span>Men's T-Shirts</span></a>`;
    stage.appendChild(shadowHost);

    const innerSpan = shadow.querySelector("span")!;
    innerSpan.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        composed: true,
        cancelable: true,
        button: 0,
      }),
    );
    expect(window.location.pathname).toBe("/list/mens_tshirts");
    expect(onRoute).toHaveBeenCalledTimes(1);
    expect(onRoute.mock.calls[0]![0]).toMatchObject({
      page: "list",
      categoryName: "mens_tshirts",
    });

    onRoute.mockClear();

    // Ignored link variants
    const ignoredCases: Array<{ html: string; init?: MouseEventInit }> = [
      { html: `<a href="/cart">Ctrl click</a>`, init: { ctrlKey: true } },
      { html: `<a href="/cart">Meta click</a>`, init: { metaKey: true } },
      { html: `<a href="/cart">Middle click</a>`, init: { button: 1 } },
      { html: `<a href="/cart" target="_blank">Blank target</a>` },
      { html: `<a href="/cart" download>Download</a>` },
      { html: `<a href="https://example.com/other">External</a>` },
      { html: `<a href="mailto:test@example.com">Mailto</a>` },
      { html: `<a href="tel:5551234567">Tel</a>` },
      { html: `<a href="#section">Hash only</a>` },
      { html: `<a>No href</a>` },
    ];

    for (const testCase of ignoredCases) {
      const container = document.createElement("div");
      container.innerHTML = testCase.html;
      stage.appendChild(container);
      const anchor = container.querySelector("a")!;
      // Prevent jsdom/real browser from actually navigating away on ignored links
      const guard = (e: Event) => e.preventDefault();
      window.addEventListener("click", guard);
      const clickEvent = new MouseEvent("click", {
        bubbles: true,
        composed: true,
        cancelable: true,
        button: testCase.init?.button ?? 0,
        ctrlKey: testCase.init?.ctrlKey ?? false,
        metaKey: testCase.init?.metaKey ?? false,
      });
      anchor.dispatchEvent(clickEvent);
      window.removeEventListener("click", guard);
    }

    expect(onRoute).not.toHaveBeenCalled();
  });
});
