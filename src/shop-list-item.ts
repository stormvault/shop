import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import "./shop-image";
import type { ShopItem } from "./types";

@customElement("shop-list-item")
export class ShopListItem extends LitElement {
  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      justify-content: center;
      text-align: center;
      margin: 0 48px;
    }

    :host([hidden]) {
      display: none !important;
    }

    shop-image {
      margin: 32px 0 16px;
    }

    shop-image::before {
      content: "";
      display: block;
      padding-top: 100%;
    }

    .title {
      color: var(--app-primary-color);
      font-weight: bold;
    }

    .price {
      color: var(--app-secondary-color);
    }

    @media (max-width: 767px) {
      :host {
        margin: 0 12px;
      }
    }
  `;

  @property({ attribute: false })
  item: Partial<ShopItem> | undefined = undefined;

  @property({ type: Boolean })
  lazy = false;

  @property({ type: String })
  loading: "lazy" | "eager" | "" = "";

  @property({ type: String, attribute: "fetchpriority" })
  fetchPriority: "high" | "low" | "auto" | "" = "";

  private _formatPrice(price: number | undefined): string {
    return typeof price === "number" && price > 0 ? `$${price.toFixed(2)}` : "";
  }

  override render() {
    const effectiveLoading = this.loading || (this.lazy ? "lazy" : "");
    return html`
      <shop-image
        .src=${this.item?.image ?? ""}
        .alt=${this.item?.title ?? ""}
        .loading=${effectiveLoading}
        .fetchPriority=${this.fetchPriority}
      ></shop-image>
      <div class="title">${this.item?.title ?? ""}</div>
      <span class="price">${this._formatPrice(this.item?.price)}</span>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-list-item": ShopListItem;
  }
}
