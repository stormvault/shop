import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CATEGORY_LIST,
  ShopCategoryData,
  resetCategoryDataCache,
} from "../src/shop-category-data";
import type { ShopCategory, ShopItem } from "../src/types";

function decodeImageDimensions(
  src: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error(`Failed to decode image: ${src}`));
    img.src = src;
  });
}

function waitForEvent<T>(target: EventTarget, eventName: string): Promise<T> {
  return new Promise((resolve) => {
    target.addEventListener(
      eventName,
      (event) => {
        resolve((event as CustomEvent<{ value: T }>).detail.value);
      },
      { once: true },
    );
  });
}

describe("shop-category-data", () => {
  beforeEach(() => {
    resetCategoryDataCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
    resetCategoryDataCache();
  });

  it("exports all 4 categories with exact titles, images, and valid 14x3 JPEG LQIP base64 placeholders", async () => {
    expect(
      CATEGORY_LIST.map((c) => ({
        name: c.name,
        title: c.title,
        image: c.image,
      })),
    ).toEqual([
      {
        name: "mens_outerwear",
        title: "Men's Outerwear",
        image: "images/mens_outerwear.jpg",
      },
      {
        name: "ladies_outerwear",
        title: "Ladies Outerwear",
        image: "images/ladies_outerwear.jpg",
      },
      {
        name: "mens_tshirts",
        title: "Men's T-Shirts",
        image: "images/mens_tshirts.jpg",
      },
      {
        name: "ladies_tshirts",
        title: "Ladies T-Shirts",
        image: "images/ladies_tshirts.jpg",
      },
    ]);

    for (const category of CATEGORY_LIST) {
      expect(category.placeholder.startsWith("data:image/jpeg;base64,")).toBe(
        true,
      );
      const dims = await decodeImageDimensions(category.placeholder);
      expect(dims).toEqual({ width: 14, height: 3 });
    }
  });

  it("fetches category JSON, resolves selected item, emits *-changed events, and shares cache across instances", async () => {
    expect(ShopCategoryData.retryDelayMs).toBe(200);
    const fetchSpy = vi.spyOn(window, "fetch");

    const store1 = document.createElement("shop-category-data");
    expect(store1).toBeInstanceOf(ShopCategoryData);
    const categoriesEvents: ShopCategory[][] = [];
    const categoryEvents: Array<ShopCategory | undefined> = [];
    const itemEvents: Array<ShopItem | undefined> = [];

    store1.addEventListener("categories-changed", (e) => {
      categoriesEvents.push(
        (e as CustomEvent<{ value: ShopCategory[] }>).detail.value,
      );
    });
    store1.addEventListener("category-changed", (e) => {
      categoryEvents.push(
        (e as CustomEvent<{ value: ShopCategory | undefined }>).detail.value,
      );
    });
    store1.addEventListener("item-changed", (e) => {
      itemEvents.push(
        (e as CustomEvent<{ value: ShopItem | undefined }>).detail.value,
      );
    });

    const itemLoaded = waitForEvent<ShopItem | undefined>(
      store1,
      "item-changed",
    );

    store1.categoryName = "mens_outerwear";
    store1.itemName = "Men+s+Tech+Shell+Full-Zip";
    document.body.append(store1);

    const resolvedItem = await itemLoaded;
    expect(categoriesEvents.length).toBe(1);
    expect(categoriesEvents[0]).toHaveLength(4);
    expect(resolvedItem).toBeDefined();
    expect(resolvedItem?.title).toBe("Men's Tech Shell Full-Zip");
    expect(resolvedItem?.price).toBe(50.2);
    expect(store1.category?.items?.length).toBe(16);
    expect(store1.failure).toBe(false);
    expect(categoryEvents.length).toBeGreaterThanOrEqual(2);
    expect(itemEvents[itemEvents.length - 1]?.name).toBe(
      "Men+s+Tech+Shell+Full-Zip",
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Second instance selecting the same category hits shared in-memory cache (0 new fetches)
    const store2 = document.createElement("shop-category-data");
    store2.categoryName = "mens_outerwear";
    store2.itemName = "Anvil+L+S+Crew+Neck+-+Grey";
    document.body.append(store2);
    await store2.updateComplete;

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(store2.category?.items?.length).toBe(16);
    expect(store2.item?.title).toBe("Anvil L/S Crew Neck - Grey");
  });

  it("handles unknown categoryName cleanly without fetching or setting failure", async () => {
    const fetchSpy = vi.spyOn(window, "fetch");
    const store = document.createElement("shop-category-data");
    store.categoryName = "invalid_category";
    document.body.append(store);
    await store.updateComplete;

    expect(store.category).toBeUndefined();
    expect(store.item).toBeUndefined();
    expect(store.failure).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sets failure on initial fetch error and retries up to 3 attempts (200ms delay) on refresh()", async () => {
    const realFetch = window.fetch.bind(window);
    let callCount = 0;

    vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
      callCount += 1;
      // Fail initial attempt (#1) and first two refresh() attempts (#2, #3); succeed on #4
      if (callCount <= 3) {
        throw new TypeError("Failed to fetch");
      }
      return realFetch(input, init);
    });

    const store = document.createElement("shop-category-data");
    const failureValues: boolean[] = [];
    store.addEventListener("failure-changed", (e) => {
      failureValues.push((e as CustomEvent<{ value: boolean }>).detail.value);
    });

    const initialFailure = waitForEvent<boolean>(store, "failure-changed");
    store.categoryName = "ladies_outerwear";
    document.body.append(store);

    expect(await initialFailure).toBe(true);
    expect(store.failure).toBe(true);
    expect(callCount).toBe(1);

    const startTime = performance.now();
    await store.refresh();
    const elapsed = performance.now() - startTime;

    expect(callCount).toBe(4);
    // 2 retries * 200ms delay >= 350ms
    expect(elapsed).toBeGreaterThanOrEqual(350);
    expect(store.failure).toBe(false);
    expect(store.category?.items?.length).toBeGreaterThan(0);
    expect(failureValues).toEqual([true, false]);
  });

  it("sets failure=true when all 3 refresh() attempts fail", async () => {
    vi.spyOn(window, "fetch").mockResolvedValue(
      new Response("Server Error", { status: 503 }),
    );

    const store = document.createElement("shop-category-data");
    const initialFailure = waitForEvent<boolean>(store, "failure-changed");
    store.categoryName = "mens_tshirts";
    document.body.append(store);
    expect(await initialFailure).toBe(true);

    await store.refresh();
    expect(window.fetch).toHaveBeenCalledTimes(4); // 1 initial + 3 refresh attempts
    expect(store.failure).toBe(true);
    expect(store.category?.items).toBeUndefined();
  });
});
