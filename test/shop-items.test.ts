import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { ShopCartItem } from "../src/shop-cart-item";
import type { ShopImage } from "../src/shop-image";
import { ShopListItem } from "../src/shop-list-item";
import type { CartEntry, SetCartItemDetail, ShopItem } from "../src/types";

const SAMPLE_ITEM: ShopItem = {
  name: "Men+s+Tech+Shell+Full-Zip",
  title: "Men's Tech Shell Full-Zip",
  category: "mens_outerwear",
  price: 50.2,
  description: "Technical full-zip shell.",
  image: "/data/images/10-15068B.jpg",
  largeImage: "/data/images/10-15068A.jpg",
};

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

describe("shop-list-item and shop-cart-item", () => {
  afterEach(async () => {
    document.body.innerHTML = "";
    await page.viewport(1280, 800);
  });

  it("renders shop-list-item 1:1 square image, formatted price, lazy loading, and 1280px / <=767px margins", async () => {
    await page.viewport(1280, 800);
    const stage = mountStage();

    // Emulate shop-list .grid + li container at 1280px (margin: 0 10px -> 1260px * 33% = 415.8px li)
    const grid = document.createElement("div");
    grid.style.display = "flex";
    grid.style.margin = "0 10px";
    const cell = document.createElement("div");
    cell.style.flex = "1 1 33%";
    cell.style.maxWidth = "33%";

    const card = document.createElement("shop-list-item");
    expect(card).toBeInstanceOf(ShopListItem);
    card.item = SAMPLE_ITEM;
    card.lazy = true;
    cell.append(card);
    grid.append(cell);
    stage.append(grid);
    await card.updateComplete;

    expect(cell.getBoundingClientRect().width).toBeCloseTo(415.8, 1);
    expect(getComputedStyle(card).marginLeft).toBe("48px");
    expect(getComputedStyle(card).marginRight).toBe("48px");

    const imgEl = card.shadowRoot!.querySelector<ShopImage>("shop-image")!;
    await imgEl.updateComplete;
    const imgRect = imgEl.getBoundingClientRect();
    // 1:1 square aspect box (415.8 - 96 = 319.8px x 319.8px)
    expect(imgRect.width).toBeCloseTo(319.8, 1);
    expect(imgRect.height).toBeCloseTo(imgRect.width, 1);
    expect(
      imgEl.shadowRoot!.querySelector("img")!.getAttribute("loading"),
    ).toBe("lazy");

    expect(card.shadowRoot!.querySelector(".title")!.textContent).toBe(
      "Men's Tech Shell Full-Zip",
    );
    expect(card.shadowRoot!.querySelector(".price")!.textContent).toBe(
      "$50.20",
    );

    // Mobile <=767px (375px viewport -> 355px * 50% = 177.5px li, 12px card margins)
    await page.viewport(375, 812);
    cell.style.flexBasis = "50%";
    cell.style.maxWidth = "50%";
    expect(cell.getBoundingClientRect().width).toBeCloseTo(177.5, 1);
    expect(getComputedStyle(card).marginLeft).toBe("12px");
    expect(getComputedStyle(card).marginRight).toBe("12px");
  });

  it("renders shop-cart-item with set-cart-item events and exact 1280px (72px), 375px (72px), and 360px (87.5px) layout parity", async () => {
    await page.viewport(1280, 800);
    const stage = mountStage();

    // Emulate shop-cart .main-frame container (max-width: 900px, padding: 0 24px)
    const frame = document.createElement("div");
    frame.style.maxWidth = "900px";
    frame.style.margin = "0 auto";
    frame.style.padding = "0 24px";

    const entry: CartEntry = {
      item: SAMPLE_ITEM,
      quantity: 2,
      size: "M",
    };

    const cartItem = document.createElement("shop-cart-item");
    expect(cartItem).toBeInstanceOf(ShopCartItem);
    cartItem.entry = entry;
    frame.append(cartItem);
    stage.append(frame);
    await cartItem.updateComplete;

    const root = cartItem.shadowRoot!;
    const thumbLink =
      root.querySelector<HTMLAnchorElement>("a[tabindex='-1']")!;
    expect(thumbLink).not.toBeNull();
    expect(thumbLink.getAttribute("href")).toBe(
      "/detail/mens_outerwear/Men+s+Tech+Shell+Full-Zip",
    );

    const select = root.querySelector<HTMLSelectElement>("#quantitySelect")!;
    expect(select.options).toHaveLength(12);
    expect(select.value).toBe("2");
    expect(root.querySelector(".size")!.textContent).toContain("Size:");
    expect(root.querySelector(".size > span")!.textContent).toBe("M");
    expect(root.querySelector(".price")!.textContent).toBe("$50.20");

    // Desktop 1280px: 900px wide x 72px high
    const desktopRect = cartItem.getBoundingClientRect();
    expect(desktopRect.width).toBe(900);
    expect(desktopRect.height).toBe(72);

    // Quantity change dispatches set-cart-item with updated quantity
    const events: SetCartItemDetail[] = [];
    cartItem.addEventListener("set-cart-item", (e) => {
      events.push(e.detail);
    });

    await userEvent.selectOptions(select, "5");
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({
      item: SAMPLE_ITEM,
      quantity: 5,
      size: "M",
    });

    // Clicking close icon button dispatches set-cart-item with quantity: 0
    const deleteBtn = root.querySelector<HTMLElement>(".delete-button")!;
    expect(deleteBtn.getAttribute("aria-label")).toBe(
      "Delete item Men's Tech Shell Full-Zip",
    );
    await userEvent.click(deleteBtn);
    expect(events).toHaveLength(2);
    expect(events[1].quantity).toBe(0);

    // Mobile 375px: 327px wide x 72px high
    await page.viewport(375, 812);
    const mobile375Rect = cartItem.getBoundingClientRect();
    expect(mobile375Rect.width).toBe(327);
    expect(mobile375Rect.height).toBe(72);

    // Narrow Mobile 360px: 312px wide x 87.5px high stacked .detail
    await page.viewport(360, 640);
    const mobile360Rect = cartItem.getBoundingClientRect();
    expect(mobile360Rect.width).toBe(312);
    expect(mobile360Rect.height).toBe(87.5);
    expect(
      getComputedStyle(root.querySelector<HTMLElement>(".detail")!)
        .flexDirection,
    ).toBe("column");
  });
});
