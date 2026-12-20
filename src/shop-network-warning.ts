import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { shopButtonStyles } from "./shop-button";
import "./shop-icons";

@customElement("shop-network-warning")
export class ShopNetworkWarning extends LitElement {
  static styles = [
    shopButtonStyles,
    css`
      :host {
        display: block;
        padding: 40px 20px;
        text-align: center;
        color: var(--app-secondary-color);
      }

      :host([hidden]),
      [hidden] {
        display: none !important;
      }

      shop-icon {
        display: inline-block;
        width: 30px;
        height: 30px;
      }

      h1 {
        margin: 50px 0 10px 0;
        font-size: 2em;
        font-weight: 300;
      }

      p {
        margin: 0;
      }

      shop-button {
        margin-top: 50px;
      }
    `,
  ];

  @property({ type: Boolean })
  offline = false;

  private _tryReconnect(): void {
    this.dispatchEvent(
      new CustomEvent<undefined>("try-reconnect", {
        bubbles: true,
        composed: true,
      }),
    );
  }

  override render() {
    return html`
      <div ?hidden=${this.offline}>
        <h1>Couldn't reach the server</h1>
      </div>
      <div ?hidden=${!this.offline}>
        <shop-icon icon="perm-scan-wifi"></shop-icon>
        <h1>No internet connection</h1>
        <p>Check if your device is connected to a mobile network or WiFi.</p>
      </div>
      <shop-button>
        <button type="button" @click=${this._tryReconnect}>Try Again</button>
      </shop-button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-network-warning": ShopNetworkWarning;
  }
}
