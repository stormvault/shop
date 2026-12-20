import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopAnalytics, type GaFunction } from "../src/shop-analytics";

function cleanupAnalyticsDom(): void {
  for (const script of Array.from(
    document.querySelectorAll("script[data-shop-analytics]"),
  )) {
    script.remove();
  }
  document.body.innerHTML = "";
  delete window.ga;
  delete window.GoogleAnalyticsObject;
  ShopAnalytics.disableRemoteScript = null;
  ShopAnalytics.analyticsSrc = "https://www.google-analytics.com/analytics.js";
}

describe("shop-analytics", () => {
  beforeEach(() => {
    cleanupAnalyticsDom();
  });

  afterEach(() => {
    cleanupAnalyticsDom();
  });

  it("uses light DOM (no ShadowRoot) and queues ga('create', key, 'auto') + ga('send', 'pageview')", () => {
    const el = document.createElement("shop-analytics");
    el.setAttribute("key", "UA-39334307-16");
    document.body.append(el);

    expect(el).toBeInstanceOf(ShopAnalytics);
    expect(el.shadowRoot).toBeNull();
    expect(el.key).toBe("UA-39334307-16");
    expect(window.GoogleAnalyticsObject).toBe("ga");
    expect(typeof window.ga).toBe("function");
    expect(typeof window.ga?.l).toBe("number");
    expect(window.ga?.q).toEqual([
      ["create", "UA-39334307-16", "auto"],
      ["send", "pageview"],
    ]);

    // Reconnecting the same instance does not duplicate create/pageview calls
    el.remove();
    document.body.append(el);
    expect(window.ga?.q).toHaveLength(2);
  });

  it("ignores elements mounted without a valid non-empty key attribute", () => {
    const emptyEl = document.createElement("shop-analytics");
    const blankEl = document.createElement("shop-analytics");
    blankEl.setAttribute("key", "   ");
    document.body.append(emptyEl, blankEl);

    expect(window.ga).toBeUndefined();
    expect(document.querySelector("script[data-shop-analytics]")).toBeNull();
  });

  it("invokes an existing predefined window.ga function without injecting duplicate scripts", () => {
    const calls: unknown[][] = [];
    const customGa: GaFunction = (...args: unknown[]) => {
      calls.push(args);
    };
    window.ga = customGa;

    const el = document.createElement("shop-analytics");
    el.key = "UA-39334307-16";
    document.body.append(el);

    expect(calls).toEqual([
      ["create", "UA-39334307-16", "auto"],
      ["send", "pageview"],
    ]);
    expect(document.querySelector("script[data-shop-analytics]")).toBeNull();
  });

  it("injects at most one async analytics script and handles network/load errors safely", async () => {
    ShopAnalytics.disableRemoteScript = false;
    ShopAnalytics.analyticsSrc = "http://127.0.0.1:1/analytics.js";

    const errorFilled = new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        const script = document.querySelector<HTMLScriptElement>(
          "script[data-shop-analytics]",
        );
        if (script) {
          observer.disconnect();
          const prevOnError = script.onerror;
          script.onerror = vi.fn((event) => {
            if (typeof prevOnError === "function") {
              prevOnError.call(script, event);
            }
            resolve();
          });
        }
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    });

    const el1 = document.createElement("shop-analytics");
    el1.setAttribute("key", "UA-39334307-16");
    const el2 = document.createElement("shop-analytics");
    el2.setAttribute("key", "UA-39334307-17");
    document.body.append(el1, el2);

    const injectedScripts = document.querySelectorAll<HTMLScriptElement>(
      "script[data-shop-analytics]",
    );
    expect(injectedScripts).toHaveLength(1);
    expect(injectedScripts[0].async).toBe(true);
    expect(injectedScripts[0].src).toBe("http://127.0.0.1:1/analytics.js");

    await errorFilled;
    expect(window.ga?.q).toHaveLength(4);
  });
});
