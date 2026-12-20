import { LitElement, css, html, type PropertyValues } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import type { PropertyChangedDetail } from "./types";

let backdropPropertyRegistered = false;

function ensureBackdropCustomProperty(): void {
  if (backdropPropertyRegistered) {
    return;
  }
  backdropPropertyRegistered = true;
  if (typeof CSS !== "undefined" && "registerProperty" in CSS) {
    try {
      CSS.registerProperty({
        name: "--drawer-backdrop",
        syntax: "<number>",
        inherits: true,
        initialValue: "0",
      });
    } catch {
      // Property already registered in this document.
    }
  }
}

function supportsScrollTimeline(): boolean {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("animation-timeline: scroll()")
  );
}

function supportsScrollInitialTarget(): boolean {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("scroll-initial-target", "nearest")
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

@customElement("shop-drawer")
export class ShopDrawer extends LitElement {
  static styles = css`
    :host {
      display: block;
    }

    :host([hidden]) {
      display: none !important;
    }

    dialog {
      --drawer-backdrop: 1;
      box-sizing: border-box;
      position: fixed;
      inset: 0;
      width: 100vw;
      max-width: 100vw;
      height: 100vh;
      height: 100svh;
      max-height: 100vh;
      max-height: 100svh;
      margin: 0;
      padding: 0;
      border: none;
      outline: none;
      background: transparent;
      color: var(--app-primary-color, #202020);
      overflow-x: auto;
      overflow-y: hidden;
      scroll-snap-type: x mandatory;
      overscroll-behavior: none;
      scrollbar-width: none;
      -webkit-overflow-scrolling: touch;
    }

    dialog:not([open]) {
      display: none;
    }

    dialog[open] {
      display: flex;
      flex-direction: row;
      flex-wrap: nowrap;
    }

    dialog::-webkit-scrollbar {
      display: none;
    }

    dialog::backdrop {
      background-color: rgba(0, 0, 0, calc(0.5 * var(--drawer-backdrop, 1)));
      overflow: hidden;
      overscroll-behavior: contain;
    }

    @supports (animation-timeline: scroll()) {
      @keyframes shop-drawer-backdrop {
        from {
          --drawer-backdrop: 1;
        }
        to {
          --drawer-backdrop: 0;
        }
      }

      dialog[open] {
        animation: shop-drawer-backdrop linear both;
        animation-timeline: scroll(x self);
      }
    }

    .sheet {
      flex: 0 0 256px;
      width: 256px;
      height: 100%;
      box-sizing: border-box;
      background-color: #fff;
      overflow-x: hidden;
      overflow-y: auto;
      overscroll-behavior: contain;
      scroll-snap-align: start;
      scroll-snap-stop: always;
    }

    .dismiss-target {
      flex: 0 0 100%;
      width: 100%;
      height: 100%;
      scroll-snap-align: start;
      scroll-snap-stop: always;
      scroll-initial-target: nearest;
    }
  `;

  @property({ type: Boolean, reflect: true })
  opened = false;

  @property({ type: Boolean, reflect: true, attribute: "swipe-open" })
  swipeOpen = false;

  @property({ type: String })
  label = "Categories";

  @query("dialog")
  private _dialog!: HTMLDialogElement | null;

  @query(".sheet")
  private _sheet!: HTMLDivElement | null;

  private _intersectionObserver: IntersectionObserver | null = null;
  private _useJsBackdropFallback = false;
  private _isOpening = false;
  private _hasReachedOpen = false;
  private _isClosing = false;
  private _openRaf1 = 0;
  private _openRaf2 = 0;
  private _openFallbackTimer = 0;
  private _closeFallbackTimer = 0;
  private _edgeSwipeStartX: number | null = null;
  private _edgeSwipeStartY = 0;

  private readonly _boundPointerDown = (event: PointerEvent): void => {
    if (!this.swipeOpen || this.opened || event.clientX > 24) {
      this._edgeSwipeStartX = null;
      return;
    }
    this._edgeSwipeStartX = event.clientX;
    this._edgeSwipeStartY = event.clientY;
  };

  private readonly _boundPointerMove = (event: PointerEvent): void => {
    if (this._edgeSwipeStartX === null || !this.swipeOpen || this.opened) {
      return;
    }
    const deltaX = event.clientX - this._edgeSwipeStartX;
    const deltaY = Math.abs(event.clientY - this._edgeSwipeStartY);
    if (deltaX > 20 && deltaX > deltaY) {
      this._edgeSwipeStartX = null;
      this.open();
    } else if (deltaY > 24) {
      this._edgeSwipeStartX = null;
    }
  };

  private readonly _boundPointerEnd = (): void => {
    this._edgeSwipeStartX = null;
  };

  override connectedCallback(): void {
    super.connectedCallback();
    ensureBackdropCustomProperty();
    this._useJsBackdropFallback = !supportsScrollTimeline();
    window.addEventListener("pointerdown", this._boundPointerDown, {
      passive: true,
    });
    window.addEventListener("pointermove", this._boundPointerMove, {
      passive: true,
    });
    window.addEventListener("pointerup", this._boundPointerEnd, {
      passive: true,
    });
    window.addEventListener("pointercancel", this._boundPointerEnd, {
      passive: true,
    });
  }

  override disconnectedCallback(): void {
    this._clearTimers();
    this._teardownIntersectionObserver();
    window.removeEventListener("pointerdown", this._boundPointerDown);
    window.removeEventListener("pointermove", this._boundPointerMove);
    window.removeEventListener("pointerup", this._boundPointerEnd);
    window.removeEventListener("pointercancel", this._boundPointerEnd);
    if (this._dialog?.open) {
      this._dialog.close();
    }
    super.disconnectedCallback();
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("opened")) {
      const previous = changed.get("opened");
      if (this.opened) {
        this._openModal();
      } else {
        this._closeModalImmediately();
      }
      if (previous !== undefined || this.opened) {
        this._notifyOpenedChanged();
      }
    }
  }

  open(): void {
    if (!this.opened) {
      this.opened = true;
    }
  }

  close(): void {
    if (this.opened) {
      this.requestClose();
    }
  }

  /**
   * Smoothly scrolls the drawer to the closed snap stop (unless reduced motion is active)
   * and finalizes `<dialog>.close()`.
   */
  requestClose(): void {
    const dialog = this._dialog;
    const sheet = this._sheet;
    if (!dialog || !dialog.open || !sheet) {
      if (this.opened) {
        this.opened = false;
      }
      return;
    }

    if (this._isClosing) {
      return;
    }

    this._clearTimers();
    this._isOpening = false;

    if (prefersReducedMotion()) {
      this._finalizeClose();
      return;
    }

    this._isClosing = true;
    const closedLeft = sheet.offsetWidth || 256;
    dialog.scrollTo({ left: closedLeft, behavior: "smooth" });
    this._closeFallbackTimer = window.setTimeout(() => {
      if (this._isClosing) {
        this._finalizeClose();
      }
    }, 360);
  }

  /**
   * Computes and applies `--drawer-backdrop` (`0..1`) from `dialog.scrollLeft`.
   * Used automatically when `animation-timeline: scroll()` is unsupported.
   */
  syncBackdropFromScroll(): number {
    const dialog = this._dialog;
    if (!dialog) {
      return 0;
    }
    const maxScroll = dialog.scrollWidth - dialog.clientWidth;
    const progress =
      maxScroll > 0
        ? 1 - Math.min(Math.max(dialog.scrollLeft / maxScroll, 0), 1)
        : this.opened
          ? 1
          : 0;
    dialog.style.setProperty("--drawer-backdrop", String(progress));
    return progress;
  }

  private _openModal(): void {
    const dialog = this._dialog;
    const sheet = this._sheet;
    if (!dialog || !sheet) {
      return;
    }

    this._clearTimers();
    this._isClosing = false;

    if (!dialog.open) {
      dialog.showModal();
    }

    this._setupIntersectionObserver();

    if (prefersReducedMotion()) {
      this._isOpening = false;
      this._hasReachedOpen = true;
      dialog.scrollTo({ left: 0, behavior: "instant" });
      if (this._useJsBackdropFallback) {
        this.syncBackdropFromScroll();
      }
      return;
    }

    this._isOpening = true;
    this._hasReachedOpen = false;
    const closedLeft = sheet.offsetWidth || 256;

    // Ensure starting from closed snap stop (mandatory fallback when `scroll-initial-target` is unsupported
    // or when re-opening a previously opened `<dialog>`).
    if (!supportsScrollInitialTarget() || dialog.scrollLeft < closedLeft) {
      dialog.scrollTo({ left: closedLeft, behavior: "instant" });
    }
    if (this._useJsBackdropFallback) {
      this.syncBackdropFromScroll();
    }

    this._openRaf1 = window.requestAnimationFrame(() => {
      this._openRaf2 = window.requestAnimationFrame(() => {
        if (!this.opened || !dialog.open) {
          return;
        }
        dialog.scrollTo({ left: 0, behavior: "smooth" });
        this._openFallbackTimer = window.setTimeout(() => {
          if (this.opened && dialog.open) {
            this._isOpening = false;
            this._hasReachedOpen = true;
            if (dialog.scrollLeft !== 0) {
              dialog.scrollTo({ left: 0, behavior: "instant" });
            }
            if (this._useJsBackdropFallback) {
              this.syncBackdropFromScroll();
            }
          }
        }, 360);
      });
    });
  }

  private _closeModalImmediately(): void {
    this._clearTimers();
    this._isOpening = false;
    this._hasReachedOpen = false;
    this._isClosing = false;
    this._teardownIntersectionObserver();
    if (this._dialog?.open) {
      this._dialog.close();
    }
  }

  private _finalizeClose(): void {
    this._clearTimers();
    this._isOpening = false;
    this._hasReachedOpen = false;
    this._isClosing = false;
    this._teardownIntersectionObserver();
    if (this._dialog?.open) {
      this._dialog.close();
    }
    if (this.opened) {
      this.opened = false;
    }
  }

  private _setupIntersectionObserver(): void {
    this._teardownIntersectionObserver();
    const dialog = this._dialog;
    const sheet = this._sheet;
    if (!dialog || !sheet || typeof IntersectionObserver === "undefined") {
      return;
    }

    const minThreshold = 1 / Math.max(window.innerWidth || 375, 1);
    this._intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target !== sheet) {
            continue;
          }
          if (entry.intersectionRatio >= 0.5) {
            this._hasReachedOpen = true;
            this._isOpening = false;
          } else if (
            (this._hasReachedOpen || this._isClosing) &&
            (!entry.isIntersecting || entry.intersectionRatio <= minThreshold)
          ) {
            this._finalizeClose();
          }
        }
      },
      {
        root: dialog,
        threshold: [0, minThreshold, 0.5, 1],
      },
    );
    this._intersectionObserver.observe(sheet);
  }

  private _teardownIntersectionObserver(): void {
    this._intersectionObserver?.disconnect();
    this._intersectionObserver = null;
  }

  private _onDialogScroll(): void {
    if (this._useJsBackdropFallback) {
      this.syncBackdropFromScroll();
    }
    const dialog = this._dialog;
    const sheet = this._sheet;
    if (!dialog || !sheet) {
      return;
    }
    const closedLeft = sheet.offsetWidth || 256;
    if (this._isOpening && dialog.scrollLeft <= 2) {
      this._isOpening = false;
      this._hasReachedOpen = true;
    } else if (
      (this._hasReachedOpen || this._isClosing) &&
      dialog.scrollLeft >= closedLeft - 1
    ) {
      this._finalizeClose();
    }
  }

  private _onDialogClick(event: MouseEvent): void {
    const sheet = this._sheet;
    if (!sheet) {
      return;
    }
    const target = event.target as Node | null;
    if (target && !sheet.contains(target)) {
      this.requestClose();
    }
  }

  private _onDialogCancel(event: Event): void {
    event.preventDefault();
    this.requestClose();
  }

  private _onDialogKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      this.requestClose();
    }
  }

  private _onDialogClose(): void {
    if (this.opened) {
      this._clearTimers();
      this._isOpening = false;
      this._hasReachedOpen = false;
      this._isClosing = false;
      this._teardownIntersectionObserver();
      this.opened = false;
    }
  }

  private _notifyOpenedChanged(): void {
    this.dispatchEvent(
      new CustomEvent<PropertyChangedDetail<boolean>>("opened-changed", {
        detail: { value: this.opened },
        bubbles: false,
        composed: true,
      }),
    );
  }

  private _clearTimers(): void {
    if (this._openRaf1) {
      window.cancelAnimationFrame(this._openRaf1);
      this._openRaf1 = 0;
    }
    if (this._openRaf2) {
      window.cancelAnimationFrame(this._openRaf2);
      this._openRaf2 = 0;
    }
    if (this._openFallbackTimer) {
      window.clearTimeout(this._openFallbackTimer);
      this._openFallbackTimer = 0;
    }
    if (this._closeFallbackTimer) {
      window.clearTimeout(this._closeFallbackTimer);
      this._closeFallbackTimer = 0;
    }
  }

  override render() {
    return html`<dialog
      aria-label=${this.label}
      @scroll=${this._onDialogScroll}
      @click=${this._onDialogClick}
      @keydown=${this._onDialogKeyDown}
      @cancel=${this._onDialogCancel}
      @close=${this._onDialogClose}
    >
      <div class="sheet" part="sheet">
        <slot></slot>
      </div>
      <div class="dismiss-target" aria-hidden="true"></div>
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-drawer": ShopDrawer;
  }
  interface HTMLElementEventMap {
    "opened-changed": CustomEvent<PropertyChangedDetail<boolean>>;
  }
}
