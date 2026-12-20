import { LitElement, css, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import type { CartEntry, PropertyChangedDetail, ShopItem } from "./types";

export const SHOP_CART_STORAGE_KEY = "shop-cart-data";

function isValidShopItem(value: unknown): value is ShopItem {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.name === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.price === "number" &&
    Number.isFinite(candidate.price)
  );
}

function isValidCartEntry(value: unknown): value is CartEntry {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    isValidShopItem(candidate.item) &&
    typeof candidate.quantity === "number" &&
    Number.isFinite(candidate.quantity) &&
    candidate.quantity > 0 &&
    typeof candidate.size === "string"
  );
}

function parseStoredCart(raw: string | null): CartEntry[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidCartEntry);
  } catch {
    return [];
  }
}

@customElement("shop-cart-data")
export class ShopCartData extends LitElement {
  static styles = css`
    :host {
      display: none !important;
    }
  `;

  private _cart: CartEntry[] = [];
  private _numItems = 0;
  private _total = 0;

  @property({ attribute: false })
  get cart(): CartEntry[] {
    return this._cart;
  }

  set cart(value: CartEntry[]) {
    const normalized = Array.isArray(value)
      ? value.filter(isValidCartEntry)
      : [];
    this._applyCart(normalized, true);
  }

  @property({ attribute: false })
  get numItems(): number {
    return this._numItems;
  }

  @property({ attribute: false })
  get total(): number {
    return this._total;
  }

  private readonly _onStorage = (event: StorageEvent): void => {
    if (event.storageArea && event.storageArea !== window.localStorage) {
      return;
    }
    if (event.key !== SHOP_CART_STORAGE_KEY && event.key !== null) {
      return;
    }
    this._applyCart(this._readFromStorage(), false);
  };

  override connectedCallback(): void {
    super.connectedCallback();
    const stored = this._readFromStorage();
    if (stored.length > 0 || this._cart.length === 0) {
      this._applyCart(stored, false, true);
    } else {
      this._writeToStorage(this._cart);
      this._emitAll();
    }
    window.addEventListener("storage", this._onStorage);
  }

  override disconnectedCallback(): void {
    window.removeEventListener("storage", this._onStorage);
    super.disconnectedCallback();
  }

  override render() {
    return nothing;
  }

  addItem(detail: CartEntry): void {
    const index = this._indexOfEntry(detail.item.name, detail.size);
    const quantity =
      index !== -1
        ? detail.quantity + this._cart[index].quantity
        : detail.quantity;
    this.setItem({
      item: detail.item,
      quantity,
      size: detail.size,
    });
  }

  setItem(detail: CartEntry): void {
    const index = this._indexOfEntry(detail.item.name, detail.size);
    if (detail.quantity <= 0) {
      if (index !== -1) {
        this._applyCart(
          [...this._cart.slice(0, index), ...this._cart.slice(index + 1)],
          true,
        );
      }
      return;
    }

    const nextEntry: CartEntry = {
      item: detail.item,
      quantity: detail.quantity,
      size: detail.size,
    };

    if (index !== -1) {
      this._applyCart(
        [
          ...this._cart.slice(0, index),
          nextEntry,
          ...this._cart.slice(index + 1),
        ],
        true,
      );
    } else {
      this._applyCart([...this._cart, nextEntry], true);
    }
  }

  clearCart(): void {
    this._applyCart([], true);
  }

  private _computeNumItems(entries: CartEntry[]): number {
    return entries.reduce((sum, entry) => sum + entry.quantity, 0);
  }

  private _computeTotal(entries: CartEntry[]): number {
    return entries.reduce(
      (sum, entry) => sum + entry.quantity * entry.item.price,
      0,
    );
  }

  private _indexOfEntry(name: string, size: string): number {
    return this._cart.findIndex(
      (entry) => entry.item.name === name && entry.size === size,
    );
  }

  private _readFromStorage(): CartEntry[] {
    try {
      return parseStoredCart(
        window.localStorage.getItem(SHOP_CART_STORAGE_KEY),
      );
    } catch {
      return [];
    }
  }

  private _writeToStorage(entries: CartEntry[]): void {
    try {
      window.localStorage.setItem(
        SHOP_CART_STORAGE_KEY,
        JSON.stringify(entries),
      );
    } catch {
      // Ignore storage quota / private-browsing write failures.
    }
  }

  private _applyCart(
    nextCart: CartEntry[],
    persist: boolean,
    forceEmit = false,
  ): void {
    const prevCart = this._cart;
    const prevNumItems = this._numItems;
    const prevTotal = this._total;

    const nextNumItems = this._computeNumItems(nextCart);
    const nextTotal = this._computeTotal(nextCart);

    this._cart = nextCart;
    this._numItems = nextNumItems;
    this._total = nextTotal;

    if (persist) {
      this._writeToStorage(nextCart);
    }

    const cartChanged = prevCart !== nextCart;
    const numChanged = prevNumItems !== nextNumItems;
    const totalChanged = prevTotal !== nextTotal;

    if (cartChanged) {
      this.requestUpdate("cart", prevCart);
    }
    if (numChanged) {
      this.requestUpdate("numItems", prevNumItems);
    }
    if (totalChanged) {
      this.requestUpdate("total", prevTotal);
    }

    if (forceEmit || cartChanged) {
      this._notify("cart-changed", nextCart);
    }
    if (forceEmit || numChanged) {
      this._notify("num-items-changed", nextNumItems);
    }
    if (forceEmit || totalChanged) {
      this._notify("total-changed", nextTotal);
    }
  }

  private _emitAll(): void {
    this._notify("cart-changed", this._cart);
    this._notify("num-items-changed", this._numItems);
    this._notify("total-changed", this._total);
  }

  private _notify<T>(eventName: string, value: T): void {
    this.dispatchEvent(
      new CustomEvent<PropertyChangedDetail<T>>(eventName, {
        detail: { value },
      }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-cart-data": ShopCartData;
  }
}
