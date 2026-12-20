import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";

const connectedHeaders = new Set<ShopHeader>();

function getScrollTop(): number {
  return Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Programmatically scrolls the window to `top` without triggering
 * directional reveal-on-scroll-up on connected `<shop-header>` instances.
 * Replaces `@polymer/app-layout/helpers/helpers.js` `scroll({ top, behavior: 'silent' })`.
 */
export function silentScrollTo(top: number): void {
  const targetTop = Math.max(0, top);
  window.scrollTo({ top: targetTop, left: 0, behavior: "instant" });
  const actualTop = getScrollTop();
  for (const header of connectedHeaders) {
    header.syncSilentScroll(actualTop);
  }
}

@customElement("shop-toolbar")
export class ShopToolbar extends LitElement {
  static styles = css`
    :host {
      display: flex;
      flex-direction: row;
      align-items: center;
      position: relative;
      height: 64px;
      padding: 0 16px;
      font-size: 20px;
      pointer-events: none;
    }

    :host([hidden]) {
      display: none !important;
    }

    ::slotted(*) {
      pointer-events: auto;
    }

    ::slotted([main-title]) {
      pointer-events: none;
      flex: 1;
    }
  `;

  render() {
    return html`<slot></slot>`;
  }
}

@customElement("shop-header")
export class ShopHeader extends LitElement {
  static styles = css`
    :host {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      z-index: 1;
      display: block;
      background-color: rgba(255, 255, 255, 0.95);
      transform: translate3d(0px, 0px, 0px);
      will-change: transform;
    }

    :host([hidden]) {
      display: none !important;
    }

    :host::before {
      position: absolute;
      right: 0px;
      bottom: -10px;
      left: 0px;
      width: 100%;
      height: 10px;
      content: "";
      transition: opacity 0.4s;
      pointer-events: none;
      opacity: 0;
      box-shadow: inset 0px 5px 6px -3px rgba(0, 0, 0, 0.2);
      will-change: opacity;
    }

    :host([shadow])::before {
      opacity: 1;
    }

    @media (prefers-reduced-motion: reduce) {
      :host::before {
        transition: none;
      }
    }

    #contentContainer {
      position: relative;
      width: 100%;
      height: 100%;
    }
  `;

  @property({ type: Boolean, reflect: true })
  condenses = true;

  @property({ type: Boolean, reflect: true })
  reveals = true;

  @property({ type: Boolean, reflect: true })
  shadow = false;

  @property({ type: String, reflect: true })
  effects = "waterfall";

  private _height = 0;
  private _maxCondense = 0;
  private _translateY = 0;
  private _lastScrollTop = 0;
  private _resizeObserver: ResizeObserver | null = null;
  private _childAttrObserver: MutationObserver | null = null;

  private readonly _boundOnScroll = (): void => {
    this._onScroll();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    connectedHeaders.add(this);
    this._lastScrollTop = getScrollTop();
    window.addEventListener("scroll", this._boundOnScroll, { passive: true });

    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver(() => {
        this.resetLayout();
      });
      this._resizeObserver.observe(this);
    }

    if (typeof MutationObserver !== "undefined") {
      this._childAttrObserver = new MutationObserver(() => {
        this.resetLayout();
      });
      this._childAttrObserver.observe(this, {
        attributes: true,
        attributeFilter: ["sticky", "hidden"],
        childList: true,
        subtree: false,
      });
    }
  }

  override firstUpdated(): void {
    this.resetLayout();
  }

  override disconnectedCallback(): void {
    window.removeEventListener("scroll", this._boundOnScroll);
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._childAttrObserver?.disconnect();
    this._childAttrObserver = null;
    connectedHeaders.delete(this);
    super.disconnectedCallback();
  }

  /**
   * Re-measures header and sticky child heights and reconciles current scroll transform & shadow.
   */
  resetLayout(): void {
    this._measureDimensions();
    const scrollTop = getScrollTop();
    if (!this.condenses || scrollTop <= 0) {
      this._translateY = 0;
    } else if (!this.reveals) {
      this._translateY = -Math.min(scrollTop, this._maxCondense);
    } else {
      this._translateY = clamp(
        this._translateY,
        -Math.min(scrollTop, this._maxCondense),
        0,
      );
    }
    this._lastScrollTop = scrollTop;
    this._applyTransformAndShadow(scrollTop);
  }

  /**
   * Synchronizes internal scroll tracking for a silent programmatic jump without triggering reveal.
   */
  syncSilentScroll(scrollTop: number): void {
    this._measureDimensions();
    if (!this.condenses || scrollTop <= 0) {
      this._translateY = 0;
    } else if (!this.reveals) {
      this._translateY = -Math.min(scrollTop, this._maxCondense);
    } else if (scrollTop > this._lastScrollTop) {
      const delta = scrollTop - this._lastScrollTop;
      this._translateY = clamp(
        this._translateY - delta,
        -Math.min(scrollTop, this._maxCondense),
        0,
      );
    } else {
      this._translateY = clamp(
        this._translateY,
        -Math.min(scrollTop, this._maxCondense),
        0,
      );
    }
    this._lastScrollTop = scrollTop;
    this._applyTransformAndShadow(scrollTop);
  }

  private _measureDimensions(): void {
    const height = this.offsetHeight;
    let stickyHeight = 0;
    for (const child of Array.from(this.children)) {
      if (
        child instanceof HTMLElement &&
        child.hasAttribute("sticky") &&
        !child.hidden &&
        !child.hasAttribute("hidden")
      ) {
        stickyHeight = child.offsetHeight;
        break;
      }
    }
    this._height = height;
    this._maxCondense = Math.max(0, height - stickyHeight);
    if (height > 0) {
      this.style.setProperty("--header-height", `${height}px`);
      document.documentElement.style.setProperty(
        "--header-height",
        `${height}px`,
      );
    }
  }

  private _onScroll(): void {
    if (this._height === 0) {
      this._measureDimensions();
    }
    const scrollTop = getScrollTop();
    const delta = scrollTop - this._lastScrollTop;
    if (delta === 0 && scrollTop > 0) {
      return;
    }

    if (!this.condenses || scrollTop <= 0) {
      this._translateY = 0;
    } else if (!this.reveals) {
      this._translateY = -Math.min(scrollTop, this._maxCondense);
    } else {
      this._translateY = clamp(
        this._translateY - delta,
        -Math.min(scrollTop, this._maxCondense),
        0,
      );
    }

    this._lastScrollTop = scrollTop;
    this._applyTransformAndShadow(scrollTop);
  }

  private _applyTransformAndShadow(scrollTop: number): void {
    this.style.transform = `translate3d(0px, ${this._translateY}px, 0px)`;
    const hasWaterfall =
      this.effects === "" || this.effects.split(/\s+/).includes("waterfall");
    const isOnScreen =
      this._height === 0 || this._height + this._translateY > 0;
    const shouldShowShadow = hasWaterfall && scrollTop > 0 && isOnScreen;
    if (this.shadow !== shouldShowShadow) {
      this.shadow = shouldShowShadow;
    }
  }

  private _onSlotChange(): void {
    this._resizeObserver?.disconnect();
    if (this._resizeObserver) {
      this._resizeObserver.observe(this);
      for (const child of Array.from(this.children)) {
        if (child instanceof HTMLElement) {
          this._resizeObserver.observe(child);
        }
      }
    }
    this.resetLayout();
  }

  override render() {
    return html`<div id="contentContainer">
      <slot @slotchange=${this._onSlotChange}></slot>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-header": ShopHeader;
    "shop-toolbar": ShopToolbar;
  }
}
