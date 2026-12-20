import { LitElement, css, nothing, type PropertyValues } from "lit";
import { customElement, property } from "lit/decorators.js";
import type { PropertyChangedDetail, ShopCategory, ShopItem } from "./types";

const INITIAL_CATEGORIES: readonly Omit<ShopCategory, "items">[] = [
  {
    name: "mens_outerwear",
    title: "Men's Outerwear",
    image: "images/mens_outerwear.jpg",
    placeholder:
      "data:image/jpeg;base64,/9j/4QAYRXhpZgAASUkqAAgAAAAAAAAAAAAAAP/sABFEdWNreQABAAQAAAAeAAD/7gAOQWRvYmUAZMAAAAAB/9sAhAAQCwsLDAsQDAwQFw8NDxcbFBAQFBsfFxcXFxcfHhcaGhoaFx4eIyUnJSMeLy8zMy8vQEBAQEBAQEBAQEBAQEBAAREPDxETERUSEhUUERQRFBoUFhYUGiYaGhwaGiYwIx4eHh4jMCsuJycnLis1NTAwNTVAQD9AQEBAQEBAQEBAQED/wAARCAADAA4DASIAAhEBAxEB/8QAXAABAQEAAAAAAAAAAAAAAAAAAAIEAQEAAAAAAAAAAAAAAAAAAAACEAAAAwYHAQAAAAAAAAAAAAAAERMBAhIyYhQhkaEDIwUVNREBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8A3dkr5e8tfpwuneJITOzIcmQpit037Bw4mnCVNOpAAQv/2Q==",
  },
  {
    name: "ladies_outerwear",
    title: "Ladies Outerwear",
    image: "images/ladies_outerwear.jpg",
    placeholder:
      "data:image/jpeg;base64,/9j/4QAYRXhpZgAASUkqAAgAAAAAAAAAAAAAAP/sABFEdWNreQABAAQAAAAeAAD/7gAOQWRvYmUAZMAAAAAB/9sAhAAQCwsLDAsQDAwQFw8NDxcbFBAQFBsfFxcXFxcfHhcaGhoaFx4eIyUnJSMeLy8zMy8vQEBAQEBAQEBAQEBAQEBAAREPDxETERUSEhUUERQRFBoUFhYUGiYaGhwaGiYwIx4eHh4jMCsuJycnLis1NTAwNTVAQD9AQEBAQEBAQEBAQED/wAARCAADAA4DASIAAhEBAxEB/8QAWQABAQAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAIDEAABAwMFAQAAAAAAAAAAAAARAAEygRIDIlITMwUVEQEBAAAAAAAAAAAAAAAAAAAAQf/aAAwDAQACEQMRAD8Avqn5meQ0kwk1UyclmLtNj7L4PQoioFf/2Q==",
  },
  {
    name: "mens_tshirts",
    title: "Men's T-Shirts",
    image: "images/mens_tshirts.jpg",
    placeholder:
      "data:image/jpeg;base64,/9j/4QAYRXhpZgAASUkqAAgAAAAAAAAAAAAAAP/sABFEdWNreQABAAQAAAAeAAD/7gAOQWRvYmUAZMAAAAAB/9sAhAAQCwsLDAsQDAwQFw8NDxcbFBAQFBsfFxcXFxcfHhcaGhoaFx4eIyUnJSMeLy8zMy8vQEBAQEBAQEBAQEBAQEBAAREPDxETERUSEhUUERQRFBoUFhYUGiYaGhwaGiYwIx4eHh4jMCsuJycnLis1NTAwNTVAQD9AQEBAQEBAQEBAQED/wAARCAADAA4DASIAAhEBAxEB/8QAWwABAQEAAAAAAAAAAAAAAAAAAAMEAQEAAAAAAAAAAAAAAAAAAAAAEAABAwEJAAAAAAAAAAAAAAARAAESEyFhodEygjMUBREAAwAAAAAAAAAAAAAAAAAAAEFC/9oADAMBAAIRAxEAPwDb7kupZU1MTGnvOCgxpvzEXTyRElCmf//Z",
  },
  {
    name: "ladies_tshirts",
    title: "Ladies T-Shirts",
    image: "images/ladies_tshirts.jpg",
    placeholder:
      "data:image/jpeg;base64,/9j/4QAYRXhpZgAASUkqAAgAAAAAAAAAAAAAAP/sABFEdWNreQABAAQAAAAeAAD/7gAOQWRvYmUAZMAAAAAB/9sAhAAQCwsLDAsQDAwQFw8NDxcbFBAQFBsfFxcXFxcfHhcaGhoaFx4eIyUnJSMeLy8zMy8vQEBAQEBAQEBAQEBAQEBAAREPDxETERUSEhUUERQRFBoUFhYUGiYaGhwaGiYwIx4eHh4jMCsuJycnLis1NTAwNTVAQD9AQEBAQEBAQEBAQED/wAARCAADAA4DASIAAhEBAxEB/8QAXwABAQEAAAAAAAAAAAAAAAAAAAMFAQEBAAAAAAAAAAAAAAAAAAABAhAAAQIDCQAAAAAAAAAAAAAAEQABITETYZECEjJCAzMVEQACAwAAAAAAAAAAAAAAAAAAATFBgf/aAAwDAQACEQMRAD8AzeADAZiFc5J7BC9Scek3VrtooilSNaf/2Q==",
  },
];

export const CATEGORY_LIST: ShopCategory[] = INITIAL_CATEGORIES.map((c) => ({
  ...c,
}));

const activeStores = new Set<ShopCategoryData>();
let cacheGeneration = 0;

/**
 * Resets cached `category.items` entries on `CATEGORY_LIST` (intended for unit tests).
 */
export function resetCategoryDataCache(): void {
  cacheGeneration += 1;
  CATEGORY_LIST.splice(
    0,
    CATEGORY_LIST.length,
    ...INITIAL_CATEGORIES.map((c) => ({ ...c })),
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

@customElement("shop-category-data")
export class ShopCategoryData extends LitElement {
  static styles = css`
    :host {
      display: none !important;
    }
  `;

  static readonly retryDelayMs = 200;

  @property({ type: String, attribute: "category-name" })
  categoryName = "";

  @property({ type: String, attribute: "item-name" })
  itemName = "";

  @property({ attribute: false })
  categories: ShopCategory[] = CATEGORY_LIST;

  @property({ attribute: false })
  category: ShopCategory | undefined = undefined;

  @property({ attribute: false })
  item: ShopItem | undefined = undefined;

  @property({ type: Boolean })
  failure = false;

  private _requestId = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    activeStores.add(this);
    this.categories = CATEGORY_LIST;
    this._notify("categories-changed", this.categories);
    if (this.hasUpdated && this.categoryName) {
      this._syncCategory(this.categoryName, 1);
    }
  }

  override disconnectedCallback(): void {
    activeStores.delete(this);
    this._requestId += 1;
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("categoryName")) {
      this._syncCategory(this.categoryName, 1);
    } else if (changed.has("itemName")) {
      this._updateItem(this._computeItem(this.category?.items, this.itemName));
    }
  }

  override render() {
    return nothing;
  }

  /**
   * Retries loading items for the current `categoryName` up to 3 times with a
   * 200ms retry delay between failed attempts.
   */
  async refresh(): Promise<void> {
    if (!this.categoryName) {
      return;
    }
    const categoryObj = this._getCategoryObject(this.categoryName);
    await this._fetchItems(categoryObj, 3);
  }

  private _getCategoryObject(name: string): ShopCategory | undefined {
    if (!name) {
      return undefined;
    }
    return CATEGORY_LIST.find((entry) => entry.name === name);
  }

  private _computeItem(
    items: ShopItem[] | undefined,
    itemName: string,
  ): ShopItem | undefined {
    if (!items || !itemName) {
      return undefined;
    }
    return items.find((candidate) => candidate.name === itemName);
  }

  private _syncCategory(categoryName: string, attempts: number): void {
    const categoryObj = this._getCategoryObject(categoryName);
    this._updateCategory(categoryObj);
    this._updateItem(this._computeItem(categoryObj?.items, this.itemName));
    void this._fetchItems(categoryObj, attempts);
  }

  private async _fetchItems(
    categoryObj: ShopCategory | undefined,
    attempts: number,
  ): Promise<void> {
    this._setFailure(false);

    if (!categoryObj || categoryObj.items) {
      return;
    }

    const requestId = ++this._requestId;
    const startGeneration = cacheGeneration;
    const url = `data/${categoryObj.name}.json`;
    let remaining = Math.max(1, attempts);

    while (remaining > 0) {
      // If another instance already populated the cache while we waited, adopt it.
      const latestCached = this._getCategoryObject(categoryObj.name);
      if (latestCached?.items) {
        if (
          requestId === this._requestId &&
          startGeneration === cacheGeneration
        ) {
          this._onCategoryItemsCached(latestCached);
        }
        return;
      }

      try {
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const parsed = (await response.json()) as ShopItem[];
        if (startGeneration !== cacheGeneration) {
          return;
        }

        // Cache on the shared CATEGORY_LIST object and create a fresh reference
        // so Lit dirty-checking triggers updates on bound views.
        categoryObj.items = parsed;
        const updatedCategory: ShopCategory = { ...categoryObj, items: parsed };
        const index = CATEGORY_LIST.findIndex(
          (entry) => entry.name === categoryObj.name,
        );
        if (index !== -1) {
          CATEGORY_LIST[index] = updatedCategory;
        }

        for (const store of activeStores) {
          if (store.categoryName === updatedCategory.name) {
            store._onCategoryItemsCached(updatedCategory);
          }
        }
        if (!activeStores.has(this) && requestId === this._requestId) {
          this._onCategoryItemsCached(updatedCategory);
        }
        return;
      } catch {
        remaining -= 1;
        if (remaining > 0) {
          await delay(ShopCategoryData.retryDelayMs);
          if (
            requestId !== this._requestId ||
            startGeneration !== cacheGeneration
          ) {
            return;
          }
        } else if (
          requestId === this._requestId &&
          startGeneration === cacheGeneration
        ) {
          this._setFailure(true);
        }
      }
    }
  }

  private _onCategoryItemsCached(updatedCategory: ShopCategory): void {
    this._setFailure(false);
    this._updateCategory(updatedCategory);
    this._updateItem(this._computeItem(updatedCategory.items, this.itemName));
  }

  private _updateCategory(next: ShopCategory | undefined): void {
    if (this.category !== next) {
      this.category = next;
      this._notify("category-changed", next);
    }
  }

  private _updateItem(next: ShopItem | undefined): void {
    if (this.item !== next) {
      this.item = next;
      this._notify("item-changed", next);
    }
  }

  private _setFailure(next: boolean): void {
    if (this.failure !== next) {
      this.failure = next;
      this._notify("failure-changed", next);
    }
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
    "shop-category-data": ShopCategoryData;
  }
}
