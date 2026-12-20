import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import "./shop-ripple-container";

@customElement("shop-tab")
export class ShopTab extends LitElement {
  static styles = css`
    [hidden],
    :host([hidden]) {
      display: none !important;
    }

    :host {
      display: inline-block;
      position: relative;
    }

    #overlay {
      pointer-events: none;
      display: none;
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      border-bottom: var(
        --shop-tab-overlay-border-bottom,
        2px solid var(--app-accent-color, currentColor)
      );
    }

    :host(.shop-tabs-overlay-static-above) #overlay {
      display: block;
    }

    @media (forced-colors: active) {
      #overlay {
        border-bottom-color: CanvasText;
      }
    }
  `;

  @property({ type: String, reflect: true })
  name = "";

  override render() {
    return html`
      <div id="overlay" part="overlay"></div>
      <shop-ripple-container>
        <slot></slot>
      </shop-ripple-container>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-tab": ShopTab;
  }
}
