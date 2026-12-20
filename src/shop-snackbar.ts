import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import type { AnnounceDetail } from "./types";

const AUTO_DISMISS_MS = 4000;

let popoverPolyfillPromise: Promise<unknown> | null = null;

export function hasNativePopoverSupport(): boolean {
  return (
    typeof HTMLElement !== "undefined" &&
    Object.hasOwn(HTMLElement.prototype, "popover")
  );
}

export function ensurePopoverPolyfill(
  forceLoad = false,
): Promise<unknown> | null {
  if (!forceLoad && hasNativePopoverSupport()) {
    return null;
  }
  if (!popoverPolyfillPromise) {
    popoverPolyfillPromise = import("@oddbird/popover-polyfill");
  }
  return popoverPolyfillPromise;
}

@customElement("shop-snackbar")
export class ShopSnackbar extends LitElement {
  static styles = css`
    :host {
      box-sizing: content-box;
      display: block;
      position: fixed;
      top: auto;
      left: calc(50% - 160px);
      right: calc(50% - 160px);
      bottom: 0;
      margin: 0;
      border: none;
      outline: none;
      max-width: none;
      max-height: none;
      overflow: visible;
      background-color: var(--app-primary-color, #202020);
      box-shadow: 0 0 10px rgba(0, 0, 0, 0.2);
      color: #fff;
      width: 320px;
      padding: 12px;
      font-size: 13px;
      line-height: 1.5;
      visibility: hidden;
      text-align: center;
      will-change: transform;
      transform: translate3d(0, 100%, 0);
      transition-property: visibility, transform, opacity, display, overlay;
      transition-behavior: allow-discrete;
      transition-duration: 0.2s;
    }

    :host([hidden]) {
      display: none !important;
    }

    :host(:is(:popover-open, .\:popover-open, .opened, [opened])) {
      visibility: visible;
      transform: translate3d(0, 0, 0);
    }

    :host(.\:popover-open),
    :host(.opened),
    :host([opened]) {
      visibility: visible;
      transform: translate3d(0, 0, 0);
    }

    @starting-style {
      :host(:is(:popover-open, .\:popover-open, .opened, [opened])) {
        transform: translate3d(0, 100%, 0);
      }
    }

    @supports not selector(:popover-open) {
      :host(:not(.\:popover-open):not(.opened):not([opened])) {
        display: none;
      }
    }

    @media (max-width: 767px) {
      :host {
        top: auto;
        bottom: 0;
        left: 0;
        right: 0;
        width: auto;
        z-index: 1;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      :host {
        transition-duration: 0s;
      }
    }
  `;

  @property({ type: Boolean, reflect: true })
  opened = false;

  @property({ type: Number })
  duration = AUTO_DISMISS_MS;

  private _closeTimerId = 0;
  private _focusedInside = false;

  private readonly _boundFocusIn = (): void => {
    this._focusedInside = true;
    this._clearCloseTimer();
  };

  private readonly _boundFocusOut = (event: FocusEvent): void => {
    const nextFocused = event.relatedTarget as Node | null;
    if (nextFocused && this.contains(nextFocused)) {
      return;
    }
    this._focusedInside = false;
    if (this.opened) {
      this._scheduleAutoDismiss();
    }
  };

  override connectedCallback(): void {
    super.connectedCallback();
    if (!this.hasAttribute("popover")) {
      this.setAttribute("popover", "manual");
    }
    this.addEventListener("focusin", this._boundFocusIn);
    this.addEventListener("focusout", this._boundFocusOut);
    void ensurePopoverPolyfill(false);
  }

  override disconnectedCallback(): void {
    this._clearCloseTimer();
    this.removeEventListener("focusin", this._boundFocusIn);
    this.removeEventListener("focusout", this._boundFocusOut);
    this._hideTopLayerPopover();
    super.disconnectedCallback();
  }

  open(message?: string): void {
    if (message !== undefined) {
      this.textContent = message;
    }

    // Suppress non-interactive toast while a modal <dialog> is actively open in the document.
    if (
      typeof document !== "undefined" &&
      document.querySelector("dialog:modal") !== null
    ) {
      return;
    }

    if (!this.hasAttribute("popover")) {
      this.setAttribute("popover", "manual");
    }

    const polyfillLoad = ensurePopoverPolyfill(false);
    this.opened = true;
    this._showTopLayerPopover();
    if (polyfillLoad) {
      void polyfillLoad.then(() => {
        if (this.opened && this.isConnected) {
          this._showTopLayerPopover();
        }
      });
    }

    const announcement = (this.textContent ?? "").trim();
    if (announcement) {
      const maybeAriaNotify = this as HTMLElement & {
        ariaNotify?: (text: string) => void;
      };
      if (typeof maybeAriaNotify.ariaNotify === "function") {
        maybeAriaNotify.ariaNotify(announcement);
      }
      this.dispatchEvent(
        new CustomEvent<AnnounceDetail>("announce", {
          detail: announcement,
          bubbles: true,
          composed: true,
        }),
      );
    }

    this._clearCloseTimer();
    if (!this._focusedInside && !this._hasFocusInside()) {
      this._scheduleAutoDismiss();
    }
  }

  close(): void {
    this._clearCloseTimer();
    this.opened = false;
    this._hideTopLayerPopover();
  }

  private _showTopLayerPopover(): void {
    if (!this.isConnected || typeof this.showPopover !== "function") {
      return;
    }
    try {
      if (!this._isPopoverOpen()) {
        this.showPopover();
      }
    } catch {
      // Ignore InvalidStateError if already open or mid-transition.
    }
  }

  private _hideTopLayerPopover(): void {
    if (typeof this.hidePopover !== "function") {
      return;
    }
    try {
      if (this._isPopoverOpen()) {
        this.hidePopover();
      }
    } catch {
      // Ignore InvalidStateError if already hidden or detached.
    }
  }

  private _isPopoverOpen(): boolean {
    try {
      return (
        this.matches(":popover-open") ||
        this.classList.contains(":popover-open")
      );
    } catch {
      return this.classList.contains(":popover-open");
    }
  }

  private _hasFocusInside(): boolean {
    if (typeof document === "undefined" || !document.activeElement) {
      return false;
    }
    return (
      document.activeElement === this || this.contains(document.activeElement)
    );
  }

  private _scheduleAutoDismiss(): void {
    this._clearCloseTimer();
    if (this.duration <= 0) {
      return;
    }
    this._closeTimerId = window.setTimeout(() => {
      this._closeTimerId = 0;
      this.close();
    }, this.duration);
  }

  private _clearCloseTimer(): void {
    if (this._closeTimerId !== 0) {
      window.clearTimeout(this._closeTimerId);
      this._closeTimerId = 0;
    }
  }

  override render() {
    return html`<slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-snackbar": ShopSnackbar;
  }
}
