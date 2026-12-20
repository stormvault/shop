import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-list";
import {
  LAZY_ITEM_INDEX,
  PLACEHOLDER_ITEM_COUNT,
  getPluralizedQuantity,
  type ShopList,
} from "../src/shop-list";
import type { ShopCategoryData } from "../src/shop-category-data";
import { resetCategoryDataCache } from "../src/shop-category-data";
import type { ShopImage } from "../src/shop-image";
import type { ShopListItem } from "../src/shop-list-item";
import type { ChangeSectionDetail, ShopCategory, ShopItem } from "../src/types";

function makeItem(index: number): ShopItem {
  return {
    name: `Item+${index}`,
    title: `Item ${index}`,
    category: "mens_outerwear",
    price: 10 + index,
    description: "Soft.&amp;nbsp;&lt;div&gt;Features&lt;/div&gt;",
    image: "/data/images/10-15068B.jpg",
    largeImage: "/data/images/10-15068A.jpg",
  };
}

const category: ShopCategory = {
  name: "mens_outerwear",
  title: "Men's Outerwear",
  image: "/images/mens_outerwear.jpg",
  placeholder: "",
  items: [
    {
      name: "Men+s+Tech+Shell+Full-Zip",
      title: "Men's Tech Shell Full-Zip",
      category: "mens_outerwear",
      price: 50.2,
      description: "A versatile full-zip.",
      image: "/data/images/10-15068B.jpg",
      largeImage: "/data/images/10-15068A.jpg",
    },
    {
      name: "Anvil+L+S+Crew+Neck+-+Grey",
      title: "Anvil L/S Crew Neck - Grey",
      category: "mens_outerwear",
      price: 22.15,
      description: "Soft crew neck.",
      image: "/data/images/10-14154B.jpg",
      largeImage: "/data/images/10-14154A.jpg",
    },
    {
      name: "Green+Flex+Fleece+Zip+Hoodie",
      title: "Green Flex Fleece Zip Hoodie",
      category: "mens_outerwear",
      price: 45.65,
      description: "Ultra soft.",
      image: "/data/images/10-14157B.jpg",
      largeImage: "/data/images/10-14157A.jpg",
    },
  ],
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

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("shop-list", () => {
  let list: ShopList;

  beforeEach(async () => {
    await page.viewport(1280, 800);
    const stage = mountStage();
    list = document.createElement("shop-list");
    stage.append(list);
    await list.updateComplete;
  });

  afterEach(async () => {
    document.body.innerHTML = "";
    resetCategoryDataCache();
    vi.restoreAllMocks();
    await page.viewport(1280, 800);
  });

  // Ported from master:test/shop-list.html
  it("item lengths should be equal", async () => {
    list.category = category;
    await list.updateComplete;
    const items = list
      .shadowRoot!.querySelector(".grid")!
      .querySelectorAll("shop-list-item");
    expect(items.length).toBe(category.items!.length);
  });

  it("hero image should be set", async () => {
    list.category = category;
    await list.updateComplete;
    const image = list.shadowRoot!.querySelector(".hero-image") as ShopImage;
    expect(image.src).toBe(category.image);
  });

  it("title should render correctly", async () => {
    list.category = category;
    await list.updateComplete;
    const title = list.shadowRoot!.querySelector("h1")!;
    expect(title.textContent).toBe(category.title);
  });

  it("item count should render correctly", async () => {
    list.category = category;
    await list.updateComplete;
    const itemCounter = list
      .shadowRoot!.querySelector("header")!
      .querySelector("span")!;
    expect(itemCounter.textContent).toBe(
      getPluralizedQuantity(category.items!.length),
    );
    expect(itemCounter.textContent).toBe("(3 items)");
    expect(getPluralizedQuantity(1)).toBe("(1 item)");
    expect(getPluralizedQuantity(0)).toBe("");
  });

  it("failure should show shop-network-warning", async () => {
    const failureWarning = list.shadowRoot!.querySelector(
      "shop-network-warning",
    )!;
    list.failure = false;
    await list.updateComplete;
    expect(getComputedStyle(failureWarning).display).toBe("none");
    list.failure = true;
    await list.updateComplete;
    expect(getComputedStyle(failureWarning).display).not.toBe("none");
  });

  it("failure should hide grid", async () => {
    const grid = list.shadowRoot!.querySelector(".grid")!;
    list.failure = false;
    await list.updateComplete;
    expect(getComputedStyle(grid).display).not.toBe("none");
    list.failure = true;
    await list.updateComplete;
    expect(getComputedStyle(grid).display).toBe("none");
  });

  it("change-section event should fire", async () => {
    const listenerSpy = vi.fn();
    list.addEventListener("change-section", listenerSpy);
    list.category = category;
    list.setAttribute("visible", "");
    await list.updateComplete;
    await flushMicrotasks();
    expect(listenerSpy).toHaveBeenCalledTimes(1);
    const event = listenerSpy.mock
      .calls[0]![0] as CustomEvent<ChangeSectionDetail>;
    expect(event.detail).toEqual({
      category: "mens_outerwear",
      title: "Men's Outerwear",
      image: list.baseURI + category.image,
    });
  });

  // New coverage
  it("renders 10 skeleton cards without href while loading, then lazy-loads below-the-fold cards", async () => {
    const placeholderLinks = list.shadowRoot!.querySelectorAll(".grid a");
    expect(placeholderLinks.length).toBe(PLACEHOLDER_ITEM_COUNT);
    for (const link of placeholderLinks) {
      expect(link.hasAttribute("href")).toBe(false);
    }

    list.category = {
      ...category,
      items: Array.from({ length: 9 }, (_, index) => makeItem(index)),
    };
    await list.updateComplete;
    const links = list.shadowRoot!.querySelectorAll(".grid a");
    expect(links.length).toBe(9);
    expect(links[0]!.getAttribute("href")).toBe(
      "/detail/mens_outerwear/Item+0",
    );
    const cards = Array.from(
      list.shadowRoot!.querySelectorAll("shop-list-item"),
    ) as ShopListItem[];
    cards.forEach((card, index) => {
      expect(card.lazy).toBe(index >= LAZY_ITEM_INDEX);
    });

    const hero = list.shadowRoot!.querySelector(".hero-image") as ShopImage;
    expect(hero.fetchPriority).toBe("high");
  });

  it("fires show-invalid-url-warning when visible without a category", async () => {
    const invalidSpy = vi.fn();
    const sectionSpy = vi.fn();
    list.addEventListener("show-invalid-url-warning", invalidSpy);
    list.addEventListener("change-section", sectionSpy);
    list.visible = true;
    await list.updateComplete;
    await flushMicrotasks();
    expect(invalidSpy).toHaveBeenCalledTimes(1);
    expect(sectionSpy).not.toHaveBeenCalled();
  });

  it("retries loading when going back online and on try-reconnect", async () => {
    const data = list.shadowRoot!.querySelector(
      "shop-category-data",
    ) as ShopCategoryData;
    const refreshSpy = vi.spyOn(data, "refresh").mockResolvedValue();

    list.offline = true;
    await list.updateComplete;
    expect(refreshSpy).not.toHaveBeenCalled();

    list.offline = false;
    await list.updateComplete;
    expect(refreshSpy).toHaveBeenCalledTimes(1);

    const warning = list.shadowRoot!.querySelector("shop-network-warning")!;
    warning.dispatchEvent(new CustomEvent("try-reconnect"));
    expect(refreshSpy).toHaveBeenCalledTimes(2);
  });

  it("loads the category from categoryName or a legacy route", async () => {
    list.route = { prefix: "/list", path: "/mens_outerwear" };
    await list.updateComplete;
    expect(list.effectiveCategoryName).toBe("mens_outerwear");
    const data = list.shadowRoot!.querySelector(
      "shop-category-data",
    ) as ShopCategoryData;
    expect(data.categoryName).toBe("mens_outerwear");

    await vi.waitFor(
      () => {
        expect(list.category?.items?.length).toBeGreaterThan(0);
      },
      { timeout: 3000 },
    );
    expect(list.category?.title).toBe("Men's Outerwear");

    list.categoryName = "ladies_tshirts";
    await list.updateComplete;
    expect(data.categoryName).toBe("ladies_tshirts");
  });

  it("matches Polymer desktop (1280px) and mobile (375px) layout metrics", async () => {
    list.category = category;
    await list.updateComplete;
    const root = list.shadowRoot!;
    const hero = root.querySelector<HTMLElement>(".hero-image")!;
    const heading = root.querySelector<HTMLElement>("h1")!;
    const grid = root.querySelector<HTMLElement>(".grid")!;
    const lis = Array.from(root.querySelectorAll<HTMLElement>(".grid li"));

    expect(hero.getBoundingClientRect().height).toBe(320);
    expect(getComputedStyle(hero).marginBottom).toBe("32px");
    expect(getComputedStyle(heading).fontSize).toBe("16.9px");
    expect(grid.getBoundingClientRect().width).toBe(1260);
    expect(getComputedStyle(grid).margin).toBe("0px 10px 32px");
    expect(lis[0]!.getBoundingClientRect().width).toBeCloseTo(415.8, 1);
    expect(lis[1]!.getBoundingClientRect().left).toBeCloseTo(432.11, 1);
    expect(
      heading.getBoundingClientRect().top - hero.getBoundingClientRect().bottom,
    ).toBe(32);

    await page.viewport(375, 812);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(getComputedStyle(hero).display).toBe("none");
    expect(getComputedStyle(heading).fontSize).toBe("14.3px");
    expect(lis[0]!.getBoundingClientRect().width).toBe(177.5);
    expect(lis[1]!.getBoundingClientRect().left).toBe(187.5);
  });
});
