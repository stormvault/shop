import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-cart";
import {
  formatTotal,
  getPluralizedCartQuantity,
  type ShopCart,
} from "../src/shop-cart";
import type { CartEntry, ChangeSectionDetail } from "../src/types";

const cartData: CartEntry[] = [
  {
    item: {
      name: "Men+s+Tech+Shell+Full-Zip",
      title: "Men's Tech Shell Full-Zip",
      category: "mens_outerwear",
      price: 50.2,
      description: "Technical shell.",
      image: "/data/images/10-15068B.jpg",
      largeImage: "/data/images/10-15068A.jpg",
    },
    quantity: 1,
    size: "M",
  },
  {
    item: {
      name: "Ladies+Voyage+Fleece+Jacket",
      title: "Ladies Voyage Fleece Jacket",
      category: "ladies_outerwear",
      price: 48,
      description: "Cozy fleece.",
      image: "/data/images/10-24101B.jpg",
      largeImage: "/data/images/10-24101A.jpg",
    },
    quantity: 1,
    size: "M",
  },
];

function mountStage(): HTMLDivElement {
  document.body.style.margin = "0";
  const stage = document.createElement("div");
  stage.style.fontFamily = "Roboto, Noto, sans-serif";
  stage.style.fontSize = "13px";
  stage.style.lineHeight = "1.5";
  stage.style.color = "#202020";
  stage.style.setProperty("--app-primary-color", "#202020");
  stage.style.setProperty("--app-secondary-color", "#757575");
  stage.style.setProperty("--app-accent-color", "#172C50");
  document.body.append(stage);
  return stage;
}

describe("shop-cart", () => {
  let cart: ShopCart;

  beforeEach(async () => {
    await page.viewport(1280, 800);
    const stage = mountStage();
    cart = document.createElement("shop-cart");
    stage.append(cart);
    await cart.updateComplete;
  });

  afterEach(async () => {
    document.body.innerHTML = "";
    await page.viewport(1280, 800);
  });

  // Ported from master:test/shop-cart.html
  it("cart item lengths should be equal", async () => {
    cart.cart = cartData;
    await cart.updateComplete;
    const items = cart.shadowRoot!.querySelectorAll("shop-cart-item");
    expect(items.length).toBe(cartData.length);
  });

  it("total should render correctly", async () => {
    cart.total = 98.2;
    await cart.updateComplete;
    const total = cart.shadowRoot!.querySelector(".subtotal")!;
    expect(total.textContent).toBe(formatTotal(cart.total));
    expect(total.textContent).toBe("$98.20");
    expect(formatTotal(undefined)).toBe("");
    expect(formatTotal(Number.NaN)).toBe("");
  });

  it("quantity should render correctly", async () => {
    cart.cart = cartData;
    await cart.updateComplete;
    const quantity = cart
      .shadowRoot!.querySelector("header")!
      .querySelector("span")!;
    expect(quantity.textContent).toBe(
      `(${getPluralizedCartQuantity(cartData.length)})`,
    );
    expect(quantity.textContent).toBe("(2 items)");

    cart.cart = [cartData[0]!];
    await cart.updateComplete;
    expect(quantity.textContent).toBe("(1 item)");
  });

  it("main section should have visible attribute when cart has items", async () => {
    cart.cart = cartData;
    await cart.updateComplete;
    const sections = cart.shadowRoot!.querySelectorAll(".subsection");
    expect(sections[0]!.hasAttribute("visible")).toBe(false);
    expect(sections[1]!.hasAttribute("visible")).toBe(true);
  });

  it("main section should not have visible attribute when cart is empty", async () => {
    cart.cart = [];
    await cart.updateComplete;
    const sections = cart.shadowRoot!.querySelectorAll(".subsection");
    expect(sections[0]!.hasAttribute("visible")).toBe(true);
    expect(sections[1]!.hasAttribute("visible")).toBe(false);
    const emptyIcon = cart.shadowRoot!.querySelector(
      ".empty-cart shop-icon[icon='shopping-cart']",
    );
    expect(emptyIcon).not.toBeNull();
  });

  it("change-section event should fire", async () => {
    const listenerSpy = vi.fn();
    cart.addEventListener("change-section", listenerSpy);
    cart.setAttribute("visible", "");
    await cart.updateComplete;
    expect(listenerSpy).toHaveBeenCalledTimes(1);
    const event = listenerSpy.mock
      .calls[0]![0] as CustomEvent<ChangeSectionDetail>;
    expect(event.detail).toEqual({ title: "Your cart" });
    expect(event.bubbles && event.composed).toBe(true);
  });

  // Layout parity against Polymer baseline metrics
  it("matches Polymer desktop (1280px) and mobile (375px) layout metrics", async () => {
    cart.cart = cartData;
    cart.total = 98.2;
    await cart.updateComplete;

    const root = cart.shadowRoot!;
    const mainFrame = root.querySelector<HTMLElement>(".main-frame")!;
    const subtotal = root.querySelector<HTMLElement>(".subtotal")!;
    const checkoutLink = root.querySelector<HTMLAnchorElement>(
      "shop-button > a[href='/checkout']",
    )!;

    expect(mainFrame.getBoundingClientRect().width).toBe(948);
    expect(getComputedStyle(subtotal).margin).toBe("0px 64px 0px 24px");
    expect(checkoutLink.getBoundingClientRect().height).toBe(41);

    await page.viewport(375, 812);
    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(mainFrame.getBoundingClientRect().width).toBe(375);
    expect(getComputedStyle(subtotal).margin).toBe("0px 0px 0px 24px");
    const mobileBtn = checkoutLink.getBoundingClientRect();
    expect(mobileBtn.width).toBe(375);
    expect(mobileBtn.height).toBe(64);
  });
});
