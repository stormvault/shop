import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import "./shop-category-data";
import type { ShopCategoryData } from "./shop-category-data";
import { shopCommonStyles } from "./shop-common-styles";
import "./shop-image";
import "./shop-list-item";
import "./shop-network-warning";
import type {
  ChangeSectionDetail,
  PropertyChangedDetail,
  ShopCategory,
  ShopItem,
} from "./types";
import { markPerf } from "./utils/perf";

/** Legacy `app-route` style sub-route (`{ prefix, path }`) still accepted for compatibility. */
export interface ShopRoute {
  prefix?: string;
  path?: string;
}

/** Number of skeleton cards shown while the category items are loading. */
export const PLACEHOLDER_ITEM_COUNT = 10;

/** Cards at or after this index are below the first fold and lazy-load their images. */
export const LAZY_ITEM_INDEX = 6;

export function getPluralizedQuantity(quantity: number | undefined): string {
  if (!quantity) {
    return "";
  }
  return `(${quantity} ${quantity === 1 ? "item" : "items"})`;
}

export function categoryNameFromRoute(route: ShopRoute | undefined): string {
  const match = /^\/([^/]+)/.exec(route?.path ?? "");
  return match ? decodeURIComponent(match[1]!) : "";
}

@customElement("shop-list")
export class ShopList extends LitElement {
  static styles = [
    shopCommonStyles,
    css`
      :host {
        display: block;
      }

      :host([hidden]) {
        display: none !important;
      }

      .hero-image {
        position: relative;
        height: 320px;
        overflow: hidden;
        margin-bottom: 32px;
      }

      .hero-image::part(img) {
        position: absolute;
        top: 0;
        bottom: 0;
        left: -9999px;
        right: -9999px;
        max-width: none;
      }

      .grid {
        display: flex;
        flex-direction: row;
        flex-wrap: wrap;
        justify-content: space-between;
        margin: 0 10px 32px 10px;
        padding: 0;
        list-style: none;
      }

      .grid li {
        flex: 1 1;
        flex-basis: 33%;
        max-width: 33%;
      }

      .grid a {
        display: block;
        text-decoration: none;
      }

      @media (max-width: 767px) {
        .hero-image {
          display: none;
        }

        .grid li {
          flex-basis: 50%;
          max-width: 50%;
        }
      }
    `,
  ];

  /** Category name provided directly by `shop-app`. Takes precedence over `route`. */
  @property({ type: String, attribute: "category-name" })
  categoryName = "";

  /** Legacy `{ prefix, path }` sub-route (pattern `/:category`). */
  @property({ attribute: false })
  route: ShopRoute | undefined = undefined;

  @property({ attribute: false })
  category: ShopCategory | undefined = undefined;

  @property({ type: Boolean, reflect: true })
  visible = false;

  @property({ type: Boolean })
  offline = false;

  @property({ type: Boolean })
  failure = false;

  @query("shop-category-data")
  private _categoryData!: ShopCategoryData | null;

  private _changeSectionQueued = false;
  private _loggedDomChange = false;

  get effectiveCategoryName(): string {
    return this.categoryName || categoryNameFromRoute(this.route);
  }

  protected override updated(changed: PropertyValues<this>): void {
    if ((changed.has("category") || changed.has("visible")) && this.visible) {
      this._queueChangeSection();
    }

    if (
      changed.has("offline") &&
      changed.get("offline") === true &&
      !this.offline &&
      this.isConnected
    ) {
      this._tryReconnect();
    }

    if (!this._loggedDomChange && this.category?.items) {
      this._loggedDomChange = true;
      markPerf("shop-list.domChange");
    }
  }

  /** Microtask-debounced section notification (parity with Polymer `Debouncer` + `microTask`). */
  private _queueChangeSection(): void {
    if (this._changeSectionQueued) {
      return;
    }
    this._changeSectionQueued = true;
    queueMicrotask(() => {
      this._changeSectionQueued = false;
      if (!this.visible) {
        return;
      }
      const category = this.category;
      if (category) {
        this.dispatchEvent(
          new CustomEvent<ChangeSectionDetail>("change-section", {
            bubbles: true,
            composed: true,
            detail: {
              category: category.name,
              title: category.title,
              image: this.baseURI + category.image,
            },
          }),
        );
      } else {
        this.dispatchEvent(
          new CustomEvent<undefined>("show-invalid-url-warning", {
            bubbles: true,
            composed: true,
          }),
        );
      }
    });
  }

  private _tryReconnect(): void {
    void this._categoryData?.refresh();
  }

  private _onCategoryChanged(
    event: CustomEvent<PropertyChangedDetail<ShopCategory | undefined>>,
  ): void {
    this.category = event.detail.value;
  }

  private _onFailureChanged(
    event: CustomEvent<PropertyChangedDetail<boolean>>,
  ): void {
    this.failure = event.detail.value;
  }

  private _getListItems(): Array<Partial<ShopItem>> {
    return (
      this.category?.items ??
      Array.from({ length: PLACEHOLDER_ITEM_COUNT }, () => ({}))
    );
  }

  private _getItemHref(item: Partial<ShopItem>): string | undefined {
    // Placeholder cards have no name, so the link gets no href (disabled link).
    return item.name && this.category
      ? ["/detail", this.category.name, item.name].join("/")
      : undefined;
  }

  override render() {
    const category = this.category;
    return html`
      <shop-category-data
        category-name=${this.effectiveCategoryName}
        @category-changed=${this._onCategoryChanged}
        @failure-changed=${this._onFailureChanged}
      ></shop-category-data>

      <shop-image
        class="hero-image"
        alt=${category?.title ?? ""}
        src=${category?.image ?? ""}
        placeholder-img=${category?.placeholder ?? ""}
        fetchpriority="high"
      ></shop-image>

      <header>
        <h1>${category?.title ?? ""}</h1>
        <span>${getPluralizedQuantity(category?.items?.length)}</span>
      </header>

      <ul class="grid" ?hidden=${this.failure}>
        ${this._getListItems().map((item, index) => {
          const href = this._getItemHref(item);
          return html`<li>
            <a href=${href ?? nothing}
              ><shop-list-item
                .item=${item}
                ?lazy=${index >= LAZY_ITEM_INDEX}
              ></shop-list-item
            ></a>
          </li>`;
        })}
      </ul>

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
    "shop-list": ShopList;
  }
}
