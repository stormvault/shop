import { LitElement, css, html } from "lit";
import { customElement, state } from "lit/decorators.js";
import { styleMap } from "lit/directives/style-map.js";

@customElement("shop-ripple-container")
export class ShopRippleContainer extends LitElement {
  static styles = css`
    :host {
      display: inline-block;
      position: relative;
      --_ripple-color: var(--app-accent-color, currentColor);
    }

    :host([hidden]) {
      display: none !important;
    }

    .ripple {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      border-radius: inherit;
    }

    .wave {
      position: absolute;
      border-radius: 50%;
      background-color: var(--_ripple-color);
      opacity: 0;
      transform: translate(-50%, -50%) scale(0);
      transition:
        transform 0.25s ease-out,
        opacity 0.25s ease-out;
      pointer-events: none;
    }

    .wave[data-active] {
      opacity: 0.18;
      transform: translate(-50%, -50%) scale(1);
    }

    @media (prefers-reduced-motion: reduce) {
      .wave {
        transform: translate(-50%, -50%) scale(1);
        transition: none;
      }
    }
  `;

  @state()
  private _active = false;

  @state()
  private _x = "50%";

  @state()
  private _y = "50%";

  @state()
  private _diameter = 0;

  private _isDown = false;

  private readonly _handleFocusCapture = (event: FocusEvent): void => {
    // Prevent second ripple when clicking causes both pointerdown and focus.
    if (this._isDown) {
      return;
    }
    const target = event.target;
    if (target instanceof Element && !target.matches(":focus-visible")) {
      return;
    }
    this._startRipple();
  };

  private readonly _handleBlurCapture = (): void => {
    this._endRipple();
  };

  private readonly _handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    this._startRipple(event);
  };

  private readonly _handlePointerUp = (): void => {
    this._endRipple();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("focus", this._handleFocusCapture, true);
    this.addEventListener("blur", this._handleBlurCapture, true);
    this.addEventListener("pointerdown", this._handlePointerDown);
    this.addEventListener("pointerup", this._handlePointerUp);
    this.addEventListener("pointercancel", this._handlePointerUp);
    this.addEventListener("pointerleave", this._handlePointerUp);
  }

  override disconnectedCallback(): void {
    this.removeEventListener("focus", this._handleFocusCapture, true);
    this.removeEventListener("blur", this._handleBlurCapture, true);
    this.removeEventListener("pointerdown", this._handlePointerDown);
    this.removeEventListener("pointerup", this._handlePointerUp);
    this.removeEventListener("pointercancel", this._handlePointerUp);
    this.removeEventListener("pointerleave", this._handlePointerUp);
    super.disconnectedCallback();
  }

  get isRippleActive(): boolean {
    return this._active;
  }

  private _startRipple(event?: PointerEvent): void {
    this._isDown = true;
    const rect = this.getBoundingClientRect();
    const maxDim = Math.max(rect.width, rect.height, 40) * 2.2;
    this._diameter = maxDim;

    if (event && rect.width > 0 && rect.height > 0) {
      this._x = `${event.clientX - rect.left}px`;
      this._y = `${event.clientY - rect.top}px`;
    } else {
      this._x = "50%";
      this._y = "50%";
    }
    this._active = true;
  }

  private _endRipple(): void {
    this._isDown = false;
    this._active = false;
  }

  override render() {
    const size = `${this._diameter || 80}px`;
    return html`
      <slot></slot>
      <div class="ripple" aria-hidden="true">
        <span
          class="wave"
          ?data-active=${this._active}
          style=${styleMap({
            left: this._x,
            top: this._y,
            width: size,
            height: size,
          })}
        ></span>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-ripple-container": ShopRippleContainer;
  }
}
