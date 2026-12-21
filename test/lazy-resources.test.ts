import { describe, expect, it } from "vitest";

const DEFERRED_CUSTOM_ELEMENTS = [
  "shop-icon",
  "shop-icon-button",
  "shop-analytics",
  "shop-cart-data",
  "shop-cart-modal",
  "shop-snackbar",
  "shop-tabs",
  "shop-tab",
  "shop-drawer",
  "shop-network-warning",
  "shop-404-warning",
  "shop-cart-item",
  "shop-spinner",
] as const;

describe("lazy-resources deferred bundle", () => {
  it("registers all deferred custom elements cleanly via dynamic import", async () => {
    await import("../src/lazy-resources");

    for (const tagName of DEFERRED_CUSTOM_ELEMENTS) {
      expect(
        customElements.get(tagName),
        `expected <${tagName}> to be registered`,
      ).toBeDefined();
    }
  });
});
