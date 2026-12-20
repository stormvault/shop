import { LitElement, css, html, type PropertyValues } from "lit";
import { customElement, property } from "lit/decorators.js";
import { shopButtonStyles } from "./shop-button";
import "./shop-cart-item";
import { shopCommonStyles } from "./shop-common-styles";
import { shopFormStyles } from "./shop-form-styles";
import "./shop-icons";
import type { CartEntry, ChangeSectionDetail } from "./types";

export function formatTotal(total: number | undefined): string {
  return total === undefined || Number.isNaN(total)
    ? ""
    : `$${total.toFixed(2)}`;
}

export function getPluralizedCartQuantity(quantity: number): string {
  return `${quantity} ${quantity === 1 ? "item" : "items"}`;
}

@customElement("shop-cart")
export class ShopCart extends LitElement {
  static styles = [
    shopCommonStyles,
    shopButtonStyles,
    shopFormStyles,
    css`
      .list {
        margin: 40px 0;
      }

      .checkout-box {
        font-weight: bold;
        text-align: right;
        margin-right: 10px;
      }

      .subtotal {
        margin: 0 64px 0 24px;
      }

      @media (max-width: 767px) {
        .subtotal {
          margin: 0 0 0 24px;
        }
      }
    `,
  ];

  @property({ type: Number })
  total: number | undefined = undefined;

  @property({ attribute: false })
  cart: CartEntry[] = [];

  @property({ type: Boolean, reflect: true })
  visible = false;

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("visible") && this.visible) {
      this.dispatchEvent(
        new CustomEvent<ChangeSectionDetail>("change-section", {
          bubbles: true,
          composed: true,
          detail: { title: "Your cart" },
        }),
      );
    }
  }

  override render() {
    const entries = this.cart ?? [];
    const hasItems = entries.length > 0;

    return html`
      <div class="main-frame">
        <div class="subsection" ?visible=${!hasItems}>
          <p class="empty-cart">
            Your <shop-icon icon="shopping-cart"></shop-icon> is empty.
          </p>
        </div>
        <div class="subsection" ?visible=${hasItems}>
          <header>
            <h1>Your Cart</h1>
            <span>(${getPluralizedCartQuantity(entries.length)})</span>
          </header>
          <div class="list">
            ${entries.map(
              (entry) =>
                html`<shop-cart-item .entry=${entry}></shop-cart-item>`,
            )}
          </div>
          <div class="checkout-box">
            Total: <span class="subtotal">${formatTotal(this.total)}</span>
            <shop-button responsive>
              <a href="/checkout">Checkout</a>
            </shop-button>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-cart": ShopCart;
  }
}
