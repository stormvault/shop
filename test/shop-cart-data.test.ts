import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SHOP_CART_STORAGE_KEY, ShopCartData } from "../src/shop-cart-data";
import type { CartEntry, ShopItem } from "../src/types";

const TECH_SHELL: ShopItem = {
  name: "Men+s+Tech+Shell+Full-Zip",
  title: "Men's Tech Shell Full-Zip",
  category: "mens_outerwear",
  price: 50.2,
  description: "Technical full-zip shell.",
  image: "data/images/10-15068B.jpg",
  largeImage: "data/images/10-15068A.jpg",
};

const CREW_NECK: ShopItem = {
  name: "Anvil+L+S+Crew+Neck+-+Grey",
  title: "Anvil L/S Crew Neck - Grey",
  category: "mens_outerwear",
  price: 22.15,
  description: "Soft fleece crew neck.",
  image: "data/images/10-14154B.jpg",
  largeImage: "data/images/10-14154A.jpg",
};

describe("shop-cart-data", () => {
  beforeEach(() => {
    window.localStorage.removeItem(SHOP_CART_STORAGE_KEY);
  });

  afterEach(() => {
    document.body.innerHTML = "";
    window.localStorage.removeItem(SHOP_CART_STORAGE_KEY);
  });

  it("computes the 2-item baseline fixture ($94.50, numItems=3), persists to localStorage, and emits *-changed events", () => {
    const store = document.createElement("shop-cart-data");
    expect(store).toBeInstanceOf(ShopCartData);

    const numItemsHistory: number[] = [];
    const totalHistory: number[] = [];
    const cartHistory: CartEntry[][] = [];

    store.addEventListener("cart-changed", (e) => {
      cartHistory.push((e as CustomEvent<{ value: CartEntry[] }>).detail.value);
    });
    store.addEventListener("num-items-changed", (e) => {
      numItemsHistory.push((e as CustomEvent<{ value: number }>).detail.value);
    });
    store.addEventListener("total-changed", (e) => {
      totalHistory.push((e as CustomEvent<{ value: number }>).detail.value);
    });

    document.body.append(store);

    // Baseline fixture item 1: Men's Tech Shell Full-Zip (Size M, Qty 1, $50.20)
    const inputDetail: CartEntry = { item: TECH_SHELL, quantity: 1, size: "M" };
    store.addItem(inputDetail);

    // Baseline fixture item 2: Anvil L/S Crew Neck - Grey (Size L, Qty 2, $22.15 * 2 = $44.30)
    store.addItem({ item: CREW_NECK, quantity: 2, size: "L" });

    expect(store.cart).toHaveLength(2);
    expect(store.numItems).toBe(3);
    expect(store.total).toBeCloseTo(94.5, 5);
    // Input detail object was not mutated in place
    expect(inputDetail.quantity).toBe(1);

    // Verify exact localStorage key and JSON schema [{ item, quantity, size }]
    const raw = window.localStorage.getItem(SHOP_CART_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const persisted = JSON.parse(raw!) as CartEntry[];
    expect(persisted).toHaveLength(2);
    expect(Object.keys(persisted[0]).sort()).toEqual([
      "item",
      "quantity",
      "size",
    ]);
    expect(persisted[0].item.name).toBe(TECH_SHELL.name);
    expect(persisted[0].quantity).toBe(1);
    expect(persisted[0].size).toBe("M");
    expect(persisted[1].item.name).toBe(CREW_NECK.name);
    expect(persisted[1].quantity).toBe(2);
    expect(persisted[1].size).toBe("L");

    expect(numItemsHistory).toEqual([0, 1, 3]);
    expect(totalHistory[totalHistory.length - 1]).toBeCloseTo(94.5, 5);
    expect(cartHistory[cartHistory.length - 1]).toHaveLength(2);

    // A fresh <shop-cart-data> instance hydrates from localStorage on connect
    const hydrated = document.createElement("shop-cart-data");
    document.body.append(hydrated);
    expect(hydrated.cart).toHaveLength(2);
    expect(hydrated.numItems).toBe(3);
    expect(hydrated.total).toBeCloseTo(94.5, 5);
  });

  it("merges quantities by (item.name, size), updates/deletes via setItem, and clears via clearCart()", () => {
    const store = document.createElement("shop-cart-data");
    document.body.append(store);

    store.addItem({ item: TECH_SHELL, quantity: 1, size: "M" });
    // Same item, same size -> merges quantity (1 + 2 = 3)
    store.addItem({ item: TECH_SHELL, quantity: 2, size: "M" });
    // Same item, different size -> separate entry
    store.addItem({ item: TECH_SHELL, quantity: 1, size: "XL" });

    expect(store.cart).toHaveLength(2);
    expect(store.cart[0].quantity).toBe(3);
    expect(store.cart[1].size).toBe("XL");
    expect(store.numItems).toBe(4);

    // setItem updates existing entry quantity
    const prevCartRef = store.cart;
    store.setItem({ item: TECH_SHELL, quantity: 5, size: "M" });
    expect(store.cart).not.toBe(prevCartRef);
    expect(store.cart[0].quantity).toBe(5);
    expect(store.numItems).toBe(6);

    // setItem with quantity === 0 deletes that entry
    store.setItem({ item: TECH_SHELL, quantity: 0, size: "M" });
    expect(store.cart).toHaveLength(1);
    expect(store.cart[0].size).toBe("XL");
    expect(store.numItems).toBe(1);

    // clearCart empties cart and persists "[]"
    store.clearCart();
    expect(store.cart).toEqual([]);
    expect(store.numItems).toBe(0);
    expect(store.total).toBe(0);
    expect(window.localStorage.getItem(SHOP_CART_STORAGE_KEY)).toBe("[]");
  });

  it("recovers gracefully from corrupt or malformed JSON in localStorage", () => {
    window.localStorage.setItem(SHOP_CART_STORAGE_KEY, "{not-valid-json");
    const store1 = document.createElement("shop-cart-data");
    document.body.append(store1);
    expect(store1.cart).toEqual([]);
    expect(store1.numItems).toBe(0);
    expect(store1.total).toBe(0);

    window.localStorage.setItem(
      SHOP_CART_STORAGE_KEY,
      JSON.stringify([
        null,
        { bad: true },
        { item: TECH_SHELL, quantity: 2, size: "S" },
      ]),
    );
    const store2 = document.createElement("shop-cart-data");
    document.body.append(store2);
    expect(store2.cart).toHaveLength(1);
    expect(store2.numItems).toBe(2);
    expect(store2.total).toBeCloseTo(100.4, 5);
  });

  it("synchronizes cart state across tabs on window 'storage' events", () => {
    const store = document.createElement("shop-cart-data");
    document.body.append(store);
    expect(store.numItems).toBe(0);

    const externalEntries: CartEntry[] = [
      { item: CREW_NECK, quantity: 4, size: "M" },
    ];
    const serialized = JSON.stringify(externalEntries);
    window.localStorage.setItem(SHOP_CART_STORAGE_KEY, serialized);

    window.dispatchEvent(
      new StorageEvent("storage", {
        key: SHOP_CART_STORAGE_KEY,
        newValue: serialized,
        storageArea: window.localStorage,
      }),
    );

    expect(store.cart).toHaveLength(1);
    expect(store.numItems).toBe(4);
    expect(store.total).toBeCloseTo(88.6, 5);

    // Unrelated storage key is ignored
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "other-key",
        newValue: "[]",
        storageArea: window.localStorage,
      }),
    );
    expect(store.numItems).toBe(4);

    // localStorage.clear() in another tab (key === null) resets cart
    window.localStorage.removeItem(SHOP_CART_STORAGE_KEY);
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: null,
        newValue: null,
        storageArea: window.localStorage,
      }),
    );
    expect(store.cart).toEqual([]);
    expect(store.numItems).toBe(0);
    expect(store.total).toBe(0);
  });
});
