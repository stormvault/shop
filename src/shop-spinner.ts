import { LitElement, css, html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";

@customElement("shop-spinner")
export class ShopSpinner extends LitElement {
  static styles = css`
    :host {
      display: inline-block;
      width: 28px;
      height: 28px;
      --_spinner-color: var(--app-accent-color, #172c50);
      --_spinner-stroke: 3px;
    }

    :host(:not([active])),
    :host([hidden]) {
      display: none !important;
    }

    progress {
      -webkit-appearance: none;
      -moz-appearance: none;
      appearance: none;
      display: block;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: none;
      overflow: hidden;
      animation: shop-spinner-rotate 0.9s linear infinite;
    }

    progress::-webkit-progress-bar {
      background: transparent;
    }

    progress::-webkit-progress-value {
      background: transparent;
    }

    progress::-moz-progress-bar {
      background: transparent;
    }

    @supports (background-clip: border-area) {
      progress {
        border: var(--_spinner-stroke) solid transparent;
        background-image: conic-gradient(
          from 0deg,
          transparent 0deg 45deg,
          var(--_spinner-color) 270deg 360deg
        );
        background-origin: border-box;
        background-clip: border-area;
      }
    }

    @supports not (background-clip: border-area) {
      progress {
        background-image: conic-gradient(
          from 0deg,
          transparent 0deg 45deg,
          var(--_spinner-color) 270deg 360deg
        );
        -webkit-mask-image: radial-gradient(
          farthest-side,
          transparent calc(100% - var(--_spinner-stroke) - 0.5px),
          #000 calc(100% - var(--_spinner-stroke) + 0.5px)
        );
        mask-image: radial-gradient(
          farthest-side,
          transparent calc(100% - var(--_spinner-stroke) - 0.5px),
          #000 calc(100% - var(--_spinner-stroke) + 0.5px)
        );
      }
    }

    @media (forced-colors: active) {
      :host {
        --_spinner-color: CanvasText;
      }

      progress {
        forced-color-adjust: none;
        background-color: transparent;
      }

      @supports (background-clip: border-area) {
        progress {
          background-image: conic-gradient(
            from 0deg,
            Canvas 0deg 45deg,
            CanvasText 270deg 360deg
          );
        }
      }

      @supports not (background-clip: border-area) {
        progress {
          background-image: conic-gradient(
            from 0deg,
            Canvas 0deg 45deg,
            CanvasText 270deg 360deg
          );
        }
      }
    }

    @media (prefers-reduced-motion: reduce) {
      progress {
        animation-duration: 6s;
      }
    }

    @keyframes shop-spinner-rotate {
      to {
        transform: rotate(1turn);
      }
    }
  `;

  @property({ type: Boolean, reflect: true })
  active = false;

  @property({ type: String })
  label = "Loading";

  render() {
    if (!this.active) {
      return nothing;
    }

    return html`<progress aria-label=${this.label}></progress>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-spinner": ShopSpinner;
  }
}
