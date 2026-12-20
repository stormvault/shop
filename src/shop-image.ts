import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";

export const SHOP_IMAGE_ERROR_SVG =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#CCC" d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>',
  );

@customElement("shop-image")
export class ShopImage extends LitElement {
  static styles = css`
    :host {
      display: block;
      position: relative;
      overflow: hidden;
      background-size: cover;
      background-position: center;
    }

    :host([hidden]) {
      display: none !important;
    }

    img {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      max-width: 100%;
      max-height: 100%;
      margin: 0 auto;
      opacity: 0;
    }

    img[data-loaded] {
      opacity: 1;
      transition: 0.5s opacity;
    }

    @media (prefers-reduced-motion: reduce) {
      img[data-loaded] {
        transition: none;
      }
    }
  `;

  @property({ type: String })
  alt = "";

  @property({ type: String })
  src = "";

  @property({ type: String, attribute: "placeholder-img" })
  placeholderImg = "";

  @property({ type: String })
  loading: "lazy" | "eager" | "" = "";

  @property({ type: String, attribute: "fetchpriority" })
  fetchPriority: "high" | "low" | "auto" | "" = "";

  @property({ type: String })
  decoding: "async" | "sync" | "auto" = "async";

  @state()
  private _loaded = false;

  @state()
  private _useErrorFallback = false;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("src")) {
      this._loaded = false;
      this._useErrorFallback = false;
    }

    if (changed.has("placeholderImg")) {
      this.style.backgroundImage = this.placeholderImg
        ? `url('${this.placeholderImg}')`
        : "";
    }
  }

  private _onImgLoad(): void {
    this._loaded = true;
  }

  private _onImgError(): void {
    if (!this.placeholderImg && !this._useErrorFallback) {
      this._useErrorFallback = true;
    }
  }

  override render() {
    const activeSrc = this._useErrorFallback ? SHOP_IMAGE_ERROR_SVG : this.src;
    const effectiveLoading =
      this.fetchPriority === "high" && this.loading === "lazy"
        ? nothing
        : this.loading || nothing;

    return html`<img
      id="img"
      part="img"
      alt=${this.alt}
      src=${activeSrc || nothing}
      loading=${effectiveLoading}
      fetchpriority=${this.fetchPriority || nothing}
      decoding=${this.decoding || nothing}
      ?data-loaded=${this._loaded}
      @load=${this._onImgLoad}
      @error=${this._onImgError}
    />`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-image": ShopImage;
  }
}
