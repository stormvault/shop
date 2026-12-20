import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-detail";
import {
  formatPrice,
  parseDetailRoute,
  type ShopDetail,
} from "../src/shop-detail";
import type { ShopCategoryData } from "../src/shop-category-data";
import { resetCategoryDataCache } from "../src/shop-category-data";
import type { ShopImage } from "../src/shop-image";
import type {
  AddCartItemDetail,
  ChangeSectionDetail,
  ShopItem,
} from "../src/types";

const item: ShopItem = {
  name: "Men+s+Tech+Shell+Full-Zip",
  title: "Men's Tech Shell Full-Zip",
  category: "mens_outerwear",
  price: 50.2,
  description:
    "A versatile full-zip that you can wear all day long and even to the gym. This technical shell features moisture-wicking fabric, added stretch and a hidden pocket for your smartphone or media player.&amp;nbsp;&lt;div&gt;&lt;br&gt;&lt;/div&gt;&lt;div&gt;Features:&lt;/div&gt;&lt;div&gt;&lt;ul&gt;&lt;li&gt;100% polyester.&lt;/li&gt;&lt;li&gt;Smooth, technical front with textured mesh back.&lt;/li&gt;&lt;/ul&gt;&lt;/div&gt;",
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

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("shop-detail", () => {
  let detail: ShopDetail;

  beforeEach(async () => {
    await page.viewport(1280, 800);
    const stage = mountStage();
    detail = document.createElement("shop-detail");
    stage.append(detail);
    await detail.updateComplete;
  });

  afterEach(async () => {
    document.body.innerHTML = "";
    resetCategoryDataCache();
    vi.restoreAllMocks();
    await page.viewport(1280, 800);
  });

  // Ported from master:test/shop-detail.html
  it("title and price should render correctly", async () => {
    detail.item = item;
    await detail.updateComplete;
    const title = detail.shadowRoot!.querySelector("h1")!;
    expect(title.textContent).toBe(item.title);
    const price = detail.shadowRoot!.querySelector(".price")!;
    expect(price.textContent).toBe(formatPrice(item.price));
    expect(price.textContent).toBe("$50.20");
  });

  it("image should be set", async () => {
    detail.item = item;
    await detail.updateComplete;
    const image = detail.shadowRoot!.querySelector("shop-image") as ShopImage;
    expect(image.src).toBe(item.largeImage);
    expect(image.placeholderImg).toBe(item.image);
    expect(image.fetchPriority).toBe("high");
  });

  it("failure should show shop-network-warning", async () => {
    const failureWarning = detail.shadowRoot!.querySelector(
      "shop-network-warning",
    )!;
    detail.failure = false;
    await detail.updateComplete;
    expect(getComputedStyle(failureWarning).display).toBe("none");
    detail.failure = true;
    await detail.updateComplete;
    expect(getComputedStyle(failureWarning).display).not.toBe("none");
  });

  it("failure should hide content", async () => {
    const content = detail.shadowRoot!.querySelector("#content")!;
    detail.failure = false;
    await detail.updateComplete;
    expect(getComputedStyle(content).display).not.toBe("none");
    detail.failure = true;
    await detail.updateComplete;
    expect(getComputedStyle(content).display).toBe("none");
  });

  it("change-section event should fire", async () => {
    const listenerSpy = vi.fn();
    detail.addEventListener("change-section", listenerSpy);
    detail.item = item;
    detail.setAttribute("visible", "");
    await detail.updateComplete;
    await vi.waitFor(() => expect(listenerSpy).toHaveBeenCalledTimes(1));
    const event = listenerSpy.mock
      .calls[0]![0] as CustomEvent<ChangeSectionDetail>;
    expect(event.detail).toEqual({
      category: "mens_outerwear",
      title: item.title,
      description: item.description.substring(0, 100),
      image: detail.baseURI + item.image,
    });
  });

  // New coverage
  it("renders the unescaped description through the sanitizer and strips scripts and attributes", async () => {
    detail.item = {
      ...item,
      description:
        "Safe&amp;nbsp;&lt;div&gt;&lt;b&gt;Bold&lt;/b&gt;&lt;/div&gt;&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;window.__pwned = true&lt;/script&gt;&lt;p onclick=&quot;evil()&quot;&gt;Para&lt;/p&gt;",
    };
    detail.visible = true;
    await detail.updateComplete;
    const desc = detail.shadowRoot!.querySelector("#desc")!;
    await vi.waitFor(() => expect(desc.textContent).toContain("Bold"));

    expect(desc.querySelector("b")?.textContent).toBe("Bold");
    expect(desc.querySelector("img")).toBeNull();
    expect(desc.querySelector("script")).toBeNull();
    expect(desc.querySelector("[onclick]")).toBeNull();
    expect(desc.textContent).toContain("Para");
    expect(desc.textContent).toContain("Safe\u00a0");
    expect(
      (window as unknown as { __pwned?: boolean }).__pwned,
    ).toBeUndefined();
  });

  it("dispatches add-cart-item with the selected size and quantity and resets selects on item change", async () => {
    detail.item = item;
    detail.visible = true;
    await detail.updateComplete;
    await settle();

    const root = detail.shadowRoot!;
    const sizeSelect = root.querySelector<HTMLSelectElement>("#sizeSelect")!;
    const quantitySelect =
      root.querySelector<HTMLSelectElement>("#quantitySelect")!;
    expect(Array.from(sizeSelect.options).map((o) => o.value)).toEqual([
      "XS",
      "S",
      "M",
      "L",
      "XL",
    ]);
    expect(Array.from(quantitySelect.options).map((o) => o.value)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
    expect(sizeSelect.value).toBe("M");
    expect(quantitySelect.value).toBe("1");

    sizeSelect.value = "XL";
    quantitySelect.value = "3";

    const addSpy = vi.fn();
    detail.addEventListener("add-cart-item", addSpy);
    root.querySelector<HTMLButtonElement>("shop-button > button")!.click();
    expect(addSpy).toHaveBeenCalledTimes(1);
    const event = addSpy.mock.calls[0]![0] as CustomEvent<AddCartItemDetail>;
    expect(event.bubbles && event.composed).toBe(true);
    expect(event.detail).toEqual({ item, quantity: 3, size: "XL" });

    detail.item = { ...item, name: "Other", title: "Other" };
    await detail.updateComplete;
    await vi.waitFor(() => expect(sizeSelect.value).toBe("M"));
    expect(quantitySelect.value).toBe("1");
  });

  it("fades in the detail panel once an item is set", async () => {
    const panel = detail.shadowRoot!.querySelector<HTMLElement>(".detail")!;
    expect(panel.hasAttribute("has-content")).toBe(false);
    expect(getComputedStyle(panel).opacity).toBe("0");
    expect(getComputedStyle(panel).transitionDuration).toBe("0.4s");
    detail.item = item;
    await detail.updateComplete;
    expect(panel.hasAttribute("has-content")).toBe(true);
  });

  it("loads the item from a legacy route and flags unknown items as invalid URLs", async () => {
    expect(
      parseDetailRoute({ prefix: "/detail", path: "/mens_outerwear/Foo+Bar" }),
    ).toEqual({ categoryName: "mens_outerwear", itemName: "Foo+Bar" });

    const sectionSpy = vi.fn();
    const invalidSpy = vi.fn();
    detail.addEventListener("change-section", sectionSpy);
    detail.addEventListener("show-invalid-url-warning", invalidSpy);

    detail.route = {
      prefix: "/detail",
      path: "/mens_outerwear/Men+s+Tech+Shell+Full-Zip",
    };
    detail.visible = true;
    await detail.updateComplete;
    const data = detail.shadowRoot!.querySelector(
      "shop-category-data",
    ) as ShopCategoryData;
    expect(data.categoryName).toBe("mens_outerwear");
    expect(data.itemName).toBe("Men+s+Tech+Shell+Full-Zip");

    await vi.waitFor(() => expect(detail.item?.title).toBe(item.title), {
      timeout: 3000,
    });
    expect(invalidSpy).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(
        sectionSpy.mock.calls.some(
          ([e]) =>
            (e as CustomEvent<ChangeSectionDetail>).detail.title === item.title,
        ),
      ).toBe(true),
    );

    detail.itemName = "Does+Not+Exist";
    await detail.updateComplete;
    await vi.waitFor(() => expect(invalidSpy).toHaveBeenCalledTimes(1));
    expect(detail.item).toBeUndefined();
  });

  it("retries loading when going back online and on try-reconnect", async () => {
    const data = detail.shadowRoot!.querySelector(
      "shop-category-data",
    ) as ShopCategoryData;
    const refreshSpy = vi.spyOn(data, "refresh").mockResolvedValue();
    detail.offline = true;
    await detail.updateComplete;
    detail.offline = false;
    await detail.updateComplete;
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    detail
      .shadowRoot!.querySelector("shop-network-warning")!
      .dispatchEvent(new CustomEvent("try-reconnect"));
    expect(refreshSpy).toHaveBeenCalledTimes(2);
  });

  it("matches Polymer desktop (1280px) and mobile (375px) layout metrics", async () => {
    detail.item = item;
    await detail.updateComplete;
    const root = detail.shadowRoot!;
    const image = root.querySelector<HTMLElement>("shop-image")!;
    const panel = root.querySelector<HTMLElement>(".detail")!;
    const title = root.querySelector<HTMLElement>("h1")!;
    const price = root.querySelector<HTMLElement>(".price")!;
    const selects = Array.from(
      root.querySelectorAll<HTMLElement>("shop-select"),
    );
    const pickers = root.querySelector<HTMLElement>(".pickers")!;
    const button = root.querySelector<HTMLElement>("shop-button > button")!;

    const imageRect = image.getBoundingClientRect();
    expect(imageRect.width).toBe(600);
    expect(imageRect.height).toBe(600);
    expect(imageRect.left).toBe(108);
    const panelRect = panel.getBoundingClientRect();
    expect(panelRect.width).toBe(400);
    expect(panelRect.left).toBe(772);
    expect(title.getBoundingClientRect().height).toBe(28);
    expect(getComputedStyle(title).fontSize).toBe("24px");
    expect(getComputedStyle(price).margin).toBe("16px 0px 40px");
    expect(getComputedStyle(pickers).borderTop).toBe(
      "1px solid rgb(204, 204, 204)",
    );
    expect(selects[0]!.getBoundingClientRect().height).toBe(51);
    expect(selects[1]!.getBoundingClientRect().height).toBe(51);
    expect(button.getBoundingClientRect().height).toBe(36);

    await page.viewport(375, 812);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(image.getBoundingClientRect().width).toBe(300);
    expect(image.getBoundingClientRect().height).toBe(300);
    expect(image.getBoundingClientRect().left).toBe(37.5);
    expect(panel.getBoundingClientRect().width).toBe(375);
    expect(getComputedStyle(panel).padding).toBe("0px 24px");
    expect(getComputedStyle(title).fontSize).toBe("20px");
    expect(title.getBoundingClientRect().height).toBe(24);
    expect(getComputedStyle(price).margin).toBe("12px 0px 32px");
    const mobileButton = button.getBoundingClientRect();
    expect(mobileButton.width).toBe(375);
    expect(mobileButton.height).toBe(64);
  });
});
