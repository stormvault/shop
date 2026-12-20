import { LitElement, css, html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import "./shop-icon-button";
import "./shop-image";
import { shopSelectStyles } from "./shop-select";
import type { CartEntry, SetCartItemDetail } from "./types";

const QUANTITY_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

@customElement("shop-cart-item")
export class ShopCartItem extends LitElement {
  static styles = [
    shopSelectStyles,
    css`
      :host {
        display: flex;
        flex-direction: row;
        position: relative;
        margin-bottom: 24px;
      }

      :host([hidden]) {
        display: none !important;
      }

      shop-image {
        width: 72px;
        height: 72px;
      }

      shop-select > select {
        font-size: 16px;
        padding-left: 40px;
      }

      shop-select > shop-md-decorator {
        font-size: 12px;
        border: none;
      }

      .name {
        flex: 1 1 auto;
        line-height: 20px;
        font-weight: 500;
        float: left;
        width: calc(100% - 438px);
        margin-top: 26px;
        margin-right: 30px;
      }

      .name a {
        display: inline-block;
        max-width: 100%;
        text-decoration: none;
        color: var(--app-primary-color);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .price,
      .size {
        display: inline-block;
        white-space: nowrap;
        color: var(--app-secondary-color);
      }

      .size {
        min-width: 70px;
        width: 144px;
      }

      .size > span {
        margin-left: 10px;
      }

      .price {
        min-width: 70px;
        width: 100px;
      }

      .quantity {
        min-width: 80px;
        width: 160px;
      }

      .delete-button {
        width: 34px;
        height: 34px;
        color: var(--app-secondary-color);
        position: absolute;
        top: 18px;
        right: 0;
      }

      .flex {
        display: flex;
        flex-direction: row;
        flex: 1 1 auto;
        margin-left: 24px;
      }

      .detail {
        display: flex;
        flex-direction: row;
        align-items: center;
        margin-top: 26px;
        margin-right: 30px;
        height: 20px;
      }

      @media (max-width: 767px) {
        .flex {
          display: flex;
          flex-direction: column;
          margin-left: 10px;
        }

        .name {
          margin-top: 16px;
          margin-right: 0;
          width: calc(100% - 40px);
        }

        .detail {
          align-self: flex-end;
          margin: 10px 10px 0 0;
        }

        .quantity,
        .size,
        .price {
          text-align: right;
          width: auto;
        }

        .delete-button {
          top: 8px;
        }
      }

      @media (max-width: 360px) {
        .name {
          margin-top: 0;
        }

        .detail {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          align-self: flex-start;
          height: auto;
          margin-top: 0;
        }

        .delete-button {
          top: -6px;
        }

        shop-select > select {
          padding: 2px 24px 2px 40px;
        }

        .quantity,
        .size,
        .price {
          text-align: left;
          width: auto;
        }
      }
    `,
  ];

  @property({ attribute: false })
  entry: CartEntry | undefined = undefined;

  private _formatPrice(price: number | undefined): string {
    return typeof price === "number" && price > 0 ? `$${price.toFixed(2)}` : "";
  }

  private _onQuantityChange(event: Event): void {
    const select = event.currentTarget as HTMLSelectElement;
    const quantity = Number.parseInt(select.value, 10);
    if (Number.isFinite(quantity)) {
      this._setCartItem(quantity);
    }
  }

  private _removeItem(): void {
    this._setCartItem(0);
  }

  private _setCartItem(quantity: number): void {
    if (!this.entry) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent<SetCartItemDetail>("set-cart-item", {
        bubbles: true,
        composed: true,
        detail: {
          item: this.entry.item,
          quantity,
          size: this.entry.size,
        },
      }),
    );
  }

  override render() {
    if (!this.entry) {
      return nothing;
    }

    const { item, quantity, size } = this.entry;
    const itemHref = `/detail/${item.category}/${item.name}`;

    return html`
      <a href=${itemHref} title=${item.title} tabindex="-1">
        <shop-image .src=${item.image} .alt=${item.title}></shop-image>
      </a>
      <div class="flex">
        <div class="name">
          <a href=${itemHref}>${item.title}</a>
        </div>
        <div class="detail">
          <div class="quantity">
            <shop-select>
              <label prefix>Qty:</label>
              <select
                id="quantitySelect"
                aria-label="Change quantity"
                .value=${String(quantity)}
                @change=${this._onQuantityChange}
              >
                ${QUANTITY_OPTIONS.map(
                  (opt) => html`
                    <option value=${String(opt)} ?selected=${opt === quantity}>
                      ${opt}
                    </option>
                  `,
                )}
              </select>
              <shop-md-decorator aria-hidden="true"></shop-md-decorator>
            </shop-select>
          </div>
          <div class="size">Size: <span>${size}</span></div>
          <div class="price">${this._formatPrice(item.price)}</div>
          <shop-icon-button
            class="delete-button"
            icon="close"
            aria-label="Delete item ${item.title}"
            @click=${this._removeItem}
          ></shop-icon-button>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-cart-item": ShopCartItem;
  }
}
