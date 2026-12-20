import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-home";
import type { ShopHome } from "../src/shop-home";
import type { ShopImage } from "../src/shop-image";
import { CATEGORY_LIST } from "../src/shop-category-data";
import type { ChangeSectionDetail, ShopCategory } from "../src/types";

const categories: ShopCategory[] = CATEGORY_LIST.map((category) => ({
  name: category.name,
  title: category.title,
  image: category.image,
  placeholder: category.placeholder,
}));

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

describe("shop-home", () => {
  let home: ShopHome;

  beforeEach(async () => {
    await page.viewport(1280, 800);
    const stage = mountStage();
    home = document.createElement("shop-home");
    stage.append(home);
    await home.updateComplete;
  });

  afterEach(async () => {
    document.body.innerHTML = "";
    await page.viewport(1280, 800);
  });

  // Ported from master:test/shop-home.html
  it("item lengths should be equal", async () => {
    home.categories = categories;
    await home.updateComplete;
    const items = home.shadowRoot!.querySelectorAll(".item");
    expect(items.length).toBe(home.categories.length);
  });

  it("image should be set", async () => {
    home.categories = categories;
    await home.updateComplete;
    const image = home.shadowRoot!.querySelector("shop-image") as ShopImage;
    expect(image.src).toBe(categories[0]!.image);
  });

  it("title should render correctly", async () => {
    home.categories = categories;
    await home.updateComplete;
    const title = home.shadowRoot!.querySelector("h2")!;
    expect(title.textContent).toBe(categories[0]!.title);
  });

  it("link should be set", async () => {
    home.categories = categories;
    await home.updateComplete;
    const link = home.shadowRoot!.querySelector("a")!;
    expect(link.getAttribute("href")).toBe(`/list/${categories[0]!.name}`);
  });

  it("change-section event should fire", async () => {
    const listenerSpy = vi.fn();
    home.addEventListener("change-section", listenerSpy);
    home.setAttribute("visible", "");
    await home.updateComplete;
    expect(listenerSpy).toHaveBeenCalledTimes(1);
    const event = listenerSpy.mock
      .calls[0]![0] as CustomEvent<ChangeSectionDetail>;
    expect(event.detail).toEqual({ title: "Home" });
    expect(event.bubbles).toBe(true);
    expect(event.composed).toBe(true);
  });

  // New: LCP priority & lazy loading per Modern Web Guidance
  it("marks category 0 as the LCP image (fetchpriority=high, eager) and lazy-loads categories 1-3", async () => {
    home.categories = categories;
    await home.updateComplete;
    const images = Array.from(
      home.shadowRoot!.querySelectorAll("shop-image"),
    ) as ShopImage[];
    await Promise.all(images.map((image) => image.updateComplete));

    const firstImg = images[0]!.shadowRoot!.querySelector("img")!;
    expect(firstImg.getAttribute("fetchpriority")).toBe("high");
    expect(firstImg.hasAttribute("loading")).toBe(false);

    for (const image of images.slice(1)) {
      const img = image.shadowRoot!.querySelector("img")!;
      expect(img.getAttribute("loading")).toBe("lazy");
      expect(img.hasAttribute("fetchpriority")).toBe(false);
    }

    const shopNow = home.shadowRoot!.querySelector("shop-button > a")!;
    expect(shopNow.getAttribute("aria-label")).toBe(
      `${categories[0]!.title} Shop Now`,
    );
  });

  it("matches Polymer desktop (1280px) and mobile (375px) layout metrics", async () => {
    home.categories = categories;
    await home.updateComplete;
    const root = home.shadowRoot!;
    const items = Array.from(root.querySelectorAll<HTMLElement>(".item"));
    const heroes = Array.from(root.querySelectorAll<HTMLElement>("shop-image"));
    const headings = Array.from(root.querySelectorAll<HTMLElement>("h2"));
    const buttons = Array.from(
      root.querySelectorAll<HTMLElement>("shop-button > a"),
    );

    // Desktop 1280
    expect(items[0]!.getBoundingClientRect().width).toBe(1280);
    expect(items[0]!.getBoundingClientRect().height).toBeCloseTo(450.36, 1);
    expect(heroes[0]!.getBoundingClientRect().height).toBe(320);
    expect(getComputedStyle(headings[0]!).fontSize).toBe("16.9px");
    expect(getComputedStyle(headings[0]!).margin).toBe("32px 0px");
    expect(getComputedStyle(headings[2]!).fontSize).toBe("14.3px");

    // Items 3 & 4 sit side by side at 50% with zero inter-item whitespace
    const third = items[2]!.getBoundingClientRect();
    const fourth = items[3]!.getBoundingClientRect();
    expect(third.width).toBe(640);
    expect(fourth.width).toBe(640);
    expect(third.left).toBe(0);
    expect(fourth.left).toBe(640);
    expect(fourth.top).toBe(third.top);
    expect(third.height).toBeCloseTo(446.44, 1);
    expect(third.top - items[1]!.getBoundingClientRect().bottom).toBe(40);

    // Centered crop of the hero image via ::part(img)
    const heroImg = heroes[0]!.shadowRoot!.querySelector("img")!;
    expect(getComputedStyle(heroImg).left).toBe("-9999px");
    expect(getComputedStyle(heroImg).right).toBe("-9999px");
    expect(getComputedStyle(heroImg).maxWidth).toBe("none");

    expect(buttons[0]!.getBoundingClientRect().height).toBe(41);
    expect(getComputedStyle(buttons[2]!).padding).toBe("8px 44px");

    // Mobile 375
    await page.viewport(375, 812);
    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(heroes[0]!.getBoundingClientRect().height).toBe(240);
    expect(items[0]!.getBoundingClientRect().height).toBeCloseTo(354.36, 1);
    expect(getComputedStyle(headings[0]!).margin).toBe("24px 0px");
    expect(items[2]!.getBoundingClientRect().width).toBe(187.5);
    expect(items[3]!.getBoundingClientRect().left).toBe(187.5);
    expect(items[2]!.getBoundingClientRect().height).toBeCloseTo(350.44, 1);
    expect(getComputedStyle(buttons[2]!).padding).toBe("8px 24px");
    expect(getComputedStyle(buttons[0]!).padding).toBe("8px 44px");
  });

  it("shows the delayed focus ring on the focused image link", async () => {
    home.categories = categories;
    await home.updateComplete;
    const link =
      home.shadowRoot!.querySelector<HTMLAnchorElement>(".image-link")!;
    const image = link.querySelector("shop-image")!;

    const before = getComputedStyle(image, "::after");
    expect(before.opacity).toBe("0");
    expect(before.transitionDelay).toBe("0.09s");

    link.focus();
    expect(home.shadowRoot!.activeElement).toBe(link);
    // Ring appears only after the 90ms transition delay
    expect(getComputedStyle(image, "::after").opacity).toBe("0");
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(getComputedStyle(image, "::after").opacity).toBe("1");
  });
});
