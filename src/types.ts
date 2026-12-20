export interface ShopItem {
  name: string;
  title: string;
  category: string;
  price: number;
  description: string;
  image: string;
  largeImage: string;
}

export interface ShopCategory {
  name: string;
  title: string;
  image: string;
  placeholder: string;
  items?: ShopItem[];
}

export interface CartEntry {
  item: ShopItem;
  quantity: number;
  size: string;
}

export interface SectionMeta {
  category?: string;
  title?: string;
  description?: string;
  image?: string;
}

export interface CheckoutResponse {
  success?: number;
  successMessage?: string;
  error?: number;
  errorMessage?: string;
}

export interface PropertyChangedDetail<T> {
  value: T;
}

export type AddCartItemDetail = CartEntry;
export type SetCartItemDetail = CartEntry;
export type ChangeSectionDetail = SectionMeta;
export type AnnounceDetail = string;

export type AddCartItemEvent = CustomEvent<AddCartItemDetail>;
export type SetCartItemEvent = CustomEvent<SetCartItemDetail>;
export type ClearCartEvent = CustomEvent<undefined>;
export type ChangeSectionEvent = CustomEvent<ChangeSectionDetail>;
export type AnnounceEvent = CustomEvent<AnnounceDetail>;
export type ShowInvalidUrlWarningEvent = CustomEvent<undefined>;
export type TryReconnectEvent = CustomEvent<undefined>;

export interface ShopEventMap {
  "add-cart-item": AddCartItemEvent;
  "set-cart-item": SetCartItemEvent;
  "clear-cart": ClearCartEvent;
  "change-section": ChangeSectionEvent;
  announce: AnnounceEvent;
  "show-invalid-url-warning": ShowInvalidUrlWarningEvent;
  "try-reconnect": TryReconnectEvent;
}

declare global {
  interface HTMLElementEventMap {
    "add-cart-item": AddCartItemEvent;
    "set-cart-item": SetCartItemEvent;
    "clear-cart": ClearCartEvent;
    "change-section": ChangeSectionEvent;
    announce: AnnounceEvent;
    "show-invalid-url-warning": ShowInvalidUrlWarningEvent;
    "try-reconnect": TryReconnectEvent;
  }
}
