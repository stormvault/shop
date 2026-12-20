import { LitElement, css, html, type PropertyValues } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import "./shop-tabs-overlay";
import type { ShopTabsOverlay } from "./shop-tabs-overlay";
import type { PropertyChangedDetail } from "./types";

@customElement("shop-tabs")
export class ShopTabs extends LitElement {
  static styles = css`
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
    }

    :host([hidden]) {
      display: none !important;
    }

    #container {
      position: relative;
    }
  `;

  @property({ type: String })
  selected = "";

  @property({ type: String, attribute: "attr-for-selected" })
  attrForSelected = "name";

  @property({ type: String, attribute: "selected-attribute" })
  selectedAttribute = "";

  @property({ attribute: false })
  selectedItem: HTMLElement | undefined = undefined;

  @query("#overlay")
  private _overlay!: ShopTabsOverlay;

  @query("slot")
  private _slot!: HTMLSlotElement;

  override updated(changed: PropertyValues<this>): void {
    if (changed.has("selected")) {
      this._notify("selected-changed", this.selected);
    }

    if (
      changed.has("selected") ||
      changed.has("attrForSelected") ||
      changed.has("selectedAttribute")
    ) {
      this._syncSelection();
    }
  }

  private _onSlotChange(): void {
    this._syncSelection();
  }

  private _getSlottedItems(): HTMLElement[] {
    if (!this._slot) {
      return Array.from(this.children).filter(
        (node): node is HTMLElement => node instanceof HTMLElement,
      );
    }
    return this._slot
      .assignedElements({ flatten: true })
      .filter((node): node is HTMLElement => node instanceof HTMLElement);
  }

  private _matchesSelection(item: HTMLElement, index: number): boolean {
    if (!this.selected) {
      return false;
    }
    if (this.attrForSelected) {
      const attrVal = item.getAttribute(this.attrForSelected);
      if (attrVal !== null) {
        return attrVal === this.selected;
      }
      const propVal = (item as unknown as Record<string, unknown>)[
        this.attrForSelected
      ];
      return propVal !== undefined && String(propVal) === this.selected;
    }
    return String(index) === this.selected;
  }

  private _syncSelection(): void {
    const items = this._getSlottedItems();
    let matchedItem: HTMLElement | undefined;

    items.forEach((item, index) => {
      const isSelected =
        matchedItem === undefined && this._matchesSelection(item, index);
      if (isSelected) {
        matchedItem = item;
      }

      item.classList.toggle("selected", isSelected);
      item.classList.toggle("iron-selected", isSelected);
      if (this.selectedAttribute) {
        item.toggleAttribute(this.selectedAttribute, isSelected);
      }

      // Per Modern Web Guidance ('tabs' & 'navbar'), category tabs are navigation links:
      // mark the active link with aria-current="page" and never set role="tablist"/"tab".
      const anchor = item.matches("a") ? item : item.querySelector("a");
      if (anchor) {
        if (isSelected) {
          anchor.setAttribute("aria-current", "page");
        } else {
          anchor.removeAttribute("aria-current");
        }
      }
    });

    if (this.selectedItem !== matchedItem) {
      this.selectedItem = matchedItem;
      this._notify("selected-item-changed", matchedItem);
    }

    if (this._overlay) {
      if (matchedItem === undefined && this.selected && items.length === 0) {
        return;
      }
      this._overlay.target = matchedItem;
    }
  }

  private _notify<T>(eventName: string, value: T): void {
    this.dispatchEvent(
      new CustomEvent<PropertyChangedDetail<T>>(eventName, {
        detail: { value },
      }),
    );
  }

  override render() {
    return html`
      <div id="container">
        <shop-tabs-overlay id="overlay" part="overlay"></shop-tabs-overlay>
        <slot @slotchange=${this._onSlotChange}></slot>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-tabs": ShopTabs;
  }
}
