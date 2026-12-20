import { LitElement, css, html } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { shopButtonStyles } from "./shop-button";
import "./shop-icon-button";
import type { AnnounceDetail } from "./types";

let cachedDiscreteExitSupport: boolean | null = null;

export function supportsClosedByAttribute(): boolean {
  return (
    typeof HTMLDialogElement !== "undefined" &&
    "closedBy" in HTMLDialogElement.prototype
  );
}

export function supportsDiscreteTopLayerExit(): boolean {
  if (cachedDiscreteExitSupport !== null) {
    return cachedDiscreteExitSupport;
  }
  if (
    typeof CSS === "undefined" ||
    typeof CSS.supports !== "function" ||
    !CSS.supports("overlay", "auto") ||
    !CSS.supports("transition-behavior", "allow-discrete") ||
    typeof document === "undefined" ||
    !document.body
  ) {
    cachedDiscreteExitSupport = false;
    return false;
  }

  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;left:-9999px;width:1px;height:1px;display:block;opacity:1;" +
    "transition-property:opacity,display;transition-duration:50ms;transition-behavior:allow-discrete;";
  document.body.appendChild(probe);
  void probe.offsetWidth;
  probe.style.opacity = "0";
  probe.style.display = "none";
  const supported =
    getComputedStyle(probe).display === "block" &&
    typeof probe.getAnimations === "function" &&
    probe.getAnimations().length > 0;
  probe.remove();
  cachedDiscreteExitSupport = supported;
  return supported;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function isPointOutsideRect(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): boolean {
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

@customElement("shop-cart-modal")
export class ShopCartModal extends LitElement {
  static styles = [
    shopButtonStyles,
    css`
      :host {
        display: block;
        color: var(--app-primary-color, #202020);
        line-height: 1.5;
      }

      :host([hidden]) {
        display: none !important;
      }

      dialog {
        box-sizing: content-box;
        position: fixed;
        top: 56px;
        right: 16px;
        bottom: auto;
        left: auto;
        width: 320px;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 12px;
        border: none;
        outline: none;
        background-color: #fff;
        color: inherit;
        box-shadow: 0 0 10px rgba(0, 0, 0, 0.2);
        will-change: transform;
        transform: translate3d(calc(100% + 16px), 0, 0);
        transition-property: transform, opacity, display, overlay;
        transition-behavior: allow-discrete;
        transition-duration: 0.2s;
        transition-delay: 0.1s;
      }

      dialog:not([open]) {
        display: none;
      }

      dialog[open] {
        display: block;
        transform: translate3d(0, 0, 0);
      }

      @starting-style {
        dialog[open] {
          transform: translate3d(calc(100% + 16px), 0, 0);
        }
      }

      dialog[open][data-closing] {
        transform: translate3d(calc(100% + 16px), 0, 0);
      }

      dialog:modal {
        overscroll-behavior: contain;
      }

      dialog::backdrop {
        background: transparent;
        overflow: hidden;
        overscroll-behavior: contain;
      }

      .layout-horizontal {
        display: flex;
        flex-direction: row;
      }

      .label {
        flex: 1;
        line-height: 24px;
        margin: 8px;
      }

      .modal-button {
        flex: 1;
        margin: 16px 8px;
      }

      .modal-button > a {
        box-sizing: border-box;
        width: 100%;
        padding: 8px 24px;
      }

      #closeBtn {
        position: absolute;
        right: 5px;
        top: 5px;
      }

      @media (max-width: 767px) {
        dialog {
          top: auto;
          bottom: 0;
          left: 0;
          right: 0;
          width: auto;
          transform: translate3d(0, 100%, 0);
        }

        dialog[open] {
          transform: translate3d(0, 0, 0);
        }

        @starting-style {
          dialog[open] {
            transform: translate3d(0, 100%, 0);
          }
        }

        dialog[open][data-closing] {
          transform: translate3d(0, 100%, 0);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        dialog {
          transition-duration: 0s;
          transition-delay: 0s;
        }
      }
    `,
  ];

  @property({ type: Boolean, reflect: true })
  opened = false;

  @query("dialog")
  private _dialog!: HTMLDialogElement | null;

  @query("#viewCartAnchor")
  private _viewCartAnchor!: HTMLAnchorElement | null;

  private _openerElement: HTMLElement | null = null;
  private _outsidePointerDown = false;
  private _dismissedByPointer = false;
  private _navigatingViaAction = false;
  private _closingPromise: Promise<void> | null = null;

  override firstUpdated(): void {
    this._viewCartAnchor?.setAttribute("autofocus", "");
  }

  override disconnectedCallback(): void {
    if (this._dialog?.open) {
      this._dialog.close();
    }
    super.disconnectedCallback();
  }

  open(): void {
    const dialog = this._dialog;
    if (!dialog) {
      this.updateComplete.then(() => {
        this.open();
      });
      return;
    }

    dialog.removeAttribute("data-closing");
    this._outsidePointerDown = false;
    this._dismissedByPointer = false;
    this._navigatingViaAction = false;
    this._openerElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    this.opened = true;

    // Announce before showModal() makes background live regions inert (Modern Web Guidance accessibility §8).
    const maybeAriaNotify = this as HTMLElement & {
      ariaNotify?: (announcement: string) => void;
    };
    if (typeof maybeAriaNotify.ariaNotify === "function") {
      maybeAriaNotify.ariaNotify("Item added to the cart");
    }
    this.dispatchEvent(
      new CustomEvent<AnnounceDetail>("announce", {
        detail: "Item added to the cart",
        bubbles: true,
        composed: true,
      }),
    );

    if (!dialog.open) {
      dialog.showModal();
    }
    this._viewCartAnchor?.focus();
  }

  close(options?: { forceClosingFallback?: boolean }): Promise<void> {
    const dialog = this._dialog;
    if (!dialog || (!dialog.open && !this.opened)) {
      this.opened = false;
      return Promise.resolve();
    }

    if (this._closingPromise) {
      return this._closingPromise;
    }

    this.opened = false;

    const useClosingFallback =
      options?.forceClosingFallback === true ||
      (!prefersReducedMotion() && !supportsDiscreteTopLayerExit());

    if (!useClosingFallback) {
      if (dialog.open) {
        dialog.close();
      }
      this._applyCloseFocusPolicy();
      return Promise.resolve();
    }

    dialog.setAttribute("data-closing", "");
    const animations =
      typeof dialog.getAnimations === "function"
        ? dialog.getAnimations({ subtree: true })
        : [];
    const animationWait =
      animations.length > 0
        ? Promise.allSettled(animations.map((anim) => anim.finished))
        : Promise.resolve();

    this._closingPromise = Promise.race([
      animationWait,
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, 350);
      }),
    ]).then(() => {
      dialog.removeAttribute("data-closing");
      if (dialog.open) {
        dialog.close();
      }
      this._applyCloseFocusPolicy();
      this._closingPromise = null;
    });

    return this._closingPromise;
  }

  /**
   * Executes outside-click backdrop dismissal when `closedby="any"` is unsupported
   * (or when invoked explicitly in cross-browser fallback tests).
   */
  async handleOutsidePointerUp(
    clientX: number,
    clientY: number,
    forceFallback = false,
  ): Promise<boolean> {
    const dialog = this._dialog;
    if (!dialog || !dialog.open || !this._outsidePointerDown) {
      this._outsidePointerDown = false;
      return false;
    }
    this._outsidePointerDown = false;

    const outside = isPointOutsideRect(
      clientX,
      clientY,
      dialog.getBoundingClientRect(),
    );
    if (!outside) {
      return false;
    }

    this._dismissedByPointer = true;
    if (forceFallback || !supportsClosedByAttribute()) {
      await this.close();
      return true;
    }
    return false;
  }

  private _onDialogPointerDown(event: PointerEvent): void {
    const dialog = this._dialog;
    if (!dialog || !dialog.open) {
      return;
    }
    const outside = isPointOutsideRect(
      event.clientX,
      event.clientY,
      dialog.getBoundingClientRect(),
    );
    this._outsidePointerDown = outside;
    if (outside) {
      this._dismissedByPointer = true;
    }
  }

  private _onDialogPointerUp(event: PointerEvent): void {
    void this.handleOutsidePointerUp(event.clientX, event.clientY, false);
  }

  private _onDialogCancel(event: Event): void {
    this._outsidePointerDown = false;
    this._dismissedByPointer = false;
    if (!prefersReducedMotion() && !supportsDiscreteTopLayerExit()) {
      event.preventDefault();
      void this.close({ forceClosingFallback: true });
      return;
    }
    this.opened = false;
  }

  private _onDialogClose(): void {
    this.opened = false;
    this._dialog?.removeAttribute("data-closing");
    this._applyCloseFocusPolicy();
  }

  private _applyCloseFocusPolicy(): void {
    const opener = this._openerElement;
    if (!opener) {
      return;
    }
    this._openerElement = null;

    if (this._dismissedByPointer) {
      this._dismissedByPointer = false;
      if (document.activeElement === opener) {
        opener.blur();
      }
      return;
    }

    if (
      !this._navigatingViaAction &&
      opener.isConnected &&
      document.activeElement !== opener
    ) {
      opener.focus();
    }
  }

  private _onActionClick(): void {
    this._navigatingViaAction = true;
    void this.close();
  }

  private _onCloseButtonClick(event: MouseEvent): void {
    // Pointer click (detail > 0) vs keyboard activation (detail === 0):
    if (event.detail > 0) {
      this._dismissedByPointer = false;
    }
    void this.close();
  }

  override render() {
    return html`<dialog
      closedby="any"
      aria-label="Added to cart"
      @cancel=${this._onDialogCancel}
      @close=${this._onDialogClose}
      @pointerdown=${this._onDialogPointerDown}
      @pointerup=${this._onDialogPointerUp}
    >
      <div class="layout-horizontal">
        <div class="label">Added to cart</div>
      </div>
      <div class="layout-horizontal">
        <shop-button class="modal-button">
          <a href="/cart" id="viewCartAnchor" @click=${this._onActionClick}
            >View Cart</a
          >
        </shop-button>
        <shop-button class="modal-button">
          <a href="/checkout" @click=${this._onActionClick}>Checkout</a>
        </shop-button>
      </div>
      <shop-icon-button
        icon="close"
        id="closeBtn"
        aria-label="Close dialog"
        @click=${this._onCloseButtonClick}
      ></shop-icon-button>
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-cart-modal": ShopCartModal;
  }
}
