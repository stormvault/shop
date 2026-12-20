import { LitElement, css, html, type PropertyValues } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { shopButtonStyles } from "./shop-button";
import "./shop-category-data";
import type { ShopCategoryData } from "./shop-category-data";
import { shopCommonStyles } from "./shop-common-styles";
import "./shop-image";
import "./shop-network-warning";
import { shopSelectStyles } from "./shop-select";
import type {
  AddCartItemDetail,
  ChangeSectionDetail,
  PropertyChangedDetail,
  ShopCategory,
  ShopItem,
} from "./types";
import { safeSetHTML, unescapeHtmlEntities } from "./utils/sanitize";

/** Legacy `app-route` style sub-route (`{ prefix, path }`) still accepted for compatibility. */
export interface ShopDetailRoute {
  prefix?: string;
  path?: string;
}

export const DEFAULT_SIZE = "M";
export const DEFAULT_QUANTITY = "1";
export const SIZES = ["XS", "S", "M", "L", "XL"] as const;
export const QUANTITIES = ["1", "2", "3", "4", "5"] as const;

export function formatPrice(price: number | undefined): string {
  return price ? `$${price.toFixed(2)}` : "";
}

export function parseDetailRoute(route: ShopDetailRoute | undefined): {
  categoryName: string;
  itemName: string;
} {
  const match = /^\/([^/]+)\/([^/]+)/.exec(route?.path ?? "");
  return match
    ? {
        categoryName: decodeURIComponent(match[1]!),
        itemName: decodeURIComponent(match[2]!),
      }
    : { categoryName: "", itemName: "" };
}

@customElement("shop-detail")
export class ShopDetail extends LitElement {
  static styles = [
    shopCommonStyles,
    shopButtonStyles,
    shopSelectStyles,
    css`
      :host {
        display: block;
      }

      :host([hidden]) {
        display: none !important;
      }

      #content {
        display: flex;
        flex-direction: row;
        justify-content: center;
      }

      shop-image {
        position: relative;
        margin: 64px 32px;
        width: 50%;
        max-width: 600px;
      }

      shop-image::part(img) {
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
        left: 0;
      }

      shop-image::before {
        content: "";
        display: block;
        padding-top: 100%;
      }

      .detail {
        margin: 64px 32px;
        width: 50%;
        max-width: 400px;
        transition: opacity 0.4s;
        opacity: 0;
      }

      .detail[has-content] {
        opacity: 1;
      }

      @media (prefers-reduced-motion: reduce) {
        .detail {
          transition: none;
        }
      }

      h1 {
        font-size: 24px;
        font-weight: 500;
        line-height: 28px;
        margin: 0;
      }

      .price {
        margin: 16px 0 40px;
        font-size: 16px;
        color: var(--app-secondary-color);
      }

      .description {
        margin: 32px 0;
      }

      .description > h2 {
        margin: 16px 0;
        font-size: 13px;
      }

      .description > p {
        margin: 0;
        color: var(--app-secondary-color);
      }

      .pickers {
        display: flex;
        flex-direction: column;
        border-top: 1px solid #ccc;
      }

      shop-select > select {
        font-size: 16px;
        padding: 16px 24px 16px 70px;
      }

      @media (max-width: 767px) {
        #content {
          flex-direction: column;
          align-items: center;
        }

        shop-image {
          margin: 0;
          width: 80%;
        }

        .detail {
          box-sizing: border-box;
          margin: 32px 0;
          padding: 0 24px;
          width: 100%;
          max-width: 600px;
        }

        h1 {
          font-size: 20px;
          line-height: 24px;
        }

        .price {
          font-size: inherit;
          margin: 12px 0 32px;
        }
      }
    `,
  ];

  /** Category name provided directly by `shop-app`. Takes precedence over `route`. */
  @property({ type: String, attribute: "category-name" })
  categoryName = "";

  /** Item name provided directly by `shop-app`. Takes precedence over `route`. */
  @property({ type: String, attribute: "item-name" })
  itemName = "";

  /** Legacy `{ prefix, path }` sub-route (pattern `/:category/:item`). */
  @property({ attribute: false })
  route: ShopDetailRoute | undefined = undefined;

  @property({ attribute: false })
  item: ShopItem | undefined = undefined;

  @property({ type: Boolean, reflect: true })
  visible = false;

  @property({ type: Boolean })
  offline = false;

  @property({ type: Boolean })
  failure = false;

  @query("shop-category-data")
  private _categoryData!: ShopCategoryData | null;

  @query("#desc")
  private _desc!: HTMLParagraphElement | null;

  @query("#sizeSelect")
  private _sizeSelect!: HTMLSelectElement | null;

  @query("#quantitySelect")
  private _quantitySelect!: HTMLSelectElement | null;

  /** Category resolved by `shop-category-data` (used to detect unknown items once loaded). */
  private _category: ShopCategory | undefined = undefined;
  private _itemChangeQueued = false;

  get effectiveCategoryName(): string {
    return this.categoryName || parseDetailRoute(this.route).categoryName;
  }

  get effectiveItemName(): string {
    return this.itemName || parseDetailRoute(this.route).itemName;
  }

  protected override updated(changed: PropertyValues<this>): void {
    if ((changed.has("item") || changed.has("visible")) && this.visible) {
      this._queueItemChanged();
    }

    if (
      changed.has("offline") &&
      changed.get("offline") === true &&
      !this.offline &&
      this.isConnected
    ) {
      this._tryReconnect();
    }
  }

  /** Microtask-debounced item update (parity with Polymer `Debouncer` + `microTask`). */
  private _queueItemChanged(): void {
    if (this._itemChangeQueued) {
      return;
    }
    this._itemChangeQueued = true;
    queueMicrotask(() => {
      this._itemChangeQueued = false;
      if (!this.visible) {
        return;
      }
      void this._applyItem(this.item);
    });
  }

  private async _applyItem(item: ShopItem | undefined): Promise<void> {
    // The description contains escaped HTML (e.g. "&lt;br&gt;"): unescape it and insert it
    // through the sanitizer instead of `innerHTML`.
    if (this._desc) {
      await safeSetHTML(
        this._desc,
        unescapeHtmlEntities(item ? item.description : ""),
      );
    }

    // Reset the select menus.
    if (this._quantitySelect) {
      this._quantitySelect.value = DEFAULT_QUANTITY;
    }
    if (this._sizeSelect) {
      this._sizeSelect.value = DEFAULT_SIZE;
    }

    if (!item && this._isUnknownItem()) {
      this.dispatchEvent(
        new CustomEvent<undefined>("show-invalid-url-warning", {
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }

    this.dispatchEvent(
      new CustomEvent<ChangeSectionDetail>("change-section", {
        bubbles: true,
        composed: true,
        detail: {
          category: item ? item.category : "",
          title: item ? item.title : "",
          description: item ? item.description.substring(0, 100) : "",
          image: item ? this.baseURI + item.image : "",
        },
      }),
    );
  }

  /**
   * True once we know the requested item cannot exist: the category name is set but unknown,
   * or the category's items have loaded without a matching item. While items are still loading
   * we keep Polymer's behaviour of announcing an empty section instead.
   */
  private _isUnknownItem(): boolean {
    if (!this.effectiveCategoryName || this.failure) {
      return false;
    }
    if (!this._category) {
      return true;
    }
    return Boolean(this._category.items && this.effectiveItemName);
  }

  private _tryReconnect(): void {
    void this._categoryData?.refresh();
  }

  private _onCategoryChanged(
    event: CustomEvent<PropertyChangedDetail<ShopCategory | undefined>>,
  ): void {
    this._category = event.detail.value;
    if (this.visible && !this.item) {
      this._queueItemChanged();
    }
  }

  private _onItemChanged(
    event: CustomEvent<PropertyChangedDetail<ShopItem | undefined>>,
  ): void {
    this.item = event.detail.value;
  }

  private _onFailureChanged(
    event: CustomEvent<PropertyChangedDetail<boolean>>,
  ): void {
    this.failure = event.detail.value;
  }

  private _addToCart(): void {
    if (!this.item) {
      return;
    }
    // Handled by shop-app.
    this.dispatchEvent(
      new CustomEvent<AddCartItemDetail>("add-cart-item", {
        bubbles: true,
        composed: true,
        detail: {
          item: this.item,
          quantity: Number.parseInt(
            this._quantitySelect?.value ?? DEFAULT_QUANTITY,
            10,
          ),
          size: this._sizeSelect?.value ?? DEFAULT_SIZE,
        },
      }),
    );
  }

  override render() {
    const item = this.item;
    return html`
      <shop-category-data
        category-name=${this.effectiveCategoryName}
        item-name=${this.effectiveItemName}
        @category-changed=${this._onCategoryChanged}
        @item-changed=${this._onItemChanged}
        @failure-changed=${this._onFailureChanged}
      ></shop-category-data>

      <div id="content" ?hidden=${this.failure}>
        <shop-image
          alt=${item?.title ?? ""}
          src=${item?.largeImage ?? ""}
          placeholder-img=${item?.image ?? ""}
          fetchpriority="high"
        ></shop-image>
        <div class="detail" ?has-content=${item != null}>
          <h1>${item?.title ?? ""}</h1>
          <div class="price">${formatPrice(item?.price)}</div>
          <div class="pickers">
            <shop-select>
              <label id="sizeLabel" for="sizeSelect" prefix>Size</label>
              <select id="sizeSelect" aria-labelledby="sizeLabel">
                ${SIZES.map(
                  (size) =>
                    html`<option
                      value=${size}
                      ?selected=${size === DEFAULT_SIZE}
                    >
                      ${size}
                    </option>`,
                )}
              </select>
              <shop-md-decorator aria-hidden="true">
                <shop-underline></shop-underline>
              </shop-md-decorator>
            </shop-select>
            <shop-select>
              <label id="quantityLabel" for="quantitySelect" prefix
                >Quantity</label
              >
              <select id="quantitySelect" aria-labelledby="quantityLabel">
                ${QUANTITIES.map(
                  (quantity) =>
                    html`<option
                      value=${quantity}
                      ?selected=${quantity === DEFAULT_QUANTITY}
                    >
                      ${quantity}
                    </option>`,
                )}
              </select>
              <shop-md-decorator aria-hidden="true">
                <shop-underline></shop-underline>
              </shop-md-decorator>
            </shop-select>
          </div>
          <div class="description">
            <h2>Description</h2>
            <p id="desc"></p>
          </div>
          <shop-button responsive>
            <button
              type="button"
              aria-label="Add this item to cart"
              @click=${this._addToCart}
            >
              Add to Cart
            </button>
          </shop-button>
        </div>
      </div>

      <shop-network-warning
        ?hidden=${!this.failure}
        ?offline=${this.offline}
        @try-reconnect=${this._tryReconnect}
      ></shop-network-warning>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-detail": ShopDetail;
  }
}
