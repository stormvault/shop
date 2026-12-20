import { LitElement, css, html } from "lit";
import { customElement } from "lit/decorators.js";
import { shopButtonStyles } from "./shop-button";
import "./shop-icons";

@customElement("shop-404-warning")
export class Shop404Warning extends LitElement {
  static styles = [
    shopButtonStyles,
    css`
      :host {
        display: block;
        text-align: center;
        color: var(--app-secondary-color);
      }

      :host([hidden]) {
        display: none !important;
      }

      shop-icon {
        display: inline-block;
        width: 60px;
        height: 60px;
      }

      h1 {
        margin: 50px 0 50px 0;
        font-size: 2em;
        font-weight: 300;
      }
    `,
  ];

  override render() {
    return html`
      <div>
        <shop-icon icon="error"></shop-icon>
        <h1>Sorry, we couldn't find that page</h1>
      </div>
      <shop-button>
        <a href="/">Go to the home page</a>
      </shop-button>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-404-warning": Shop404Warning;
  }
}
