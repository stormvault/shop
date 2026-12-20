import { LitElement, css, html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import { renderIcon, type ShopIconName } from "./shop-icons";

@customElement("shop-icon-button")
export class ShopIconButton extends LitElement {
  static override shadowRootOptions: ShadowRootInit = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  static styles = css`
    :host {
      display: inline-block;
      position: relative;
      width: 40px;
      height: 40px;
      padding: 8px;
      box-sizing: border-box;
      color: inherit;
      flex-shrink: 0;
      --_ink-color: var(
        --shop-icon-button-ink-color,
        var(--app-accent-color, currentColor)
      );
    }

    :host([hidden]) {
      display: none !important;
    }

    :host([disabled]) {
      opacity: 0.38;
      pointer-events: none;
    }

    .control {
      position: absolute;
      inset: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      margin: 0;
      padding: inherit;
      box-sizing: border-box;
      border: none;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      text-decoration: none;
      cursor: pointer;
      outline: none;
      -webkit-appearance: none;
      appearance: none;
      -webkit-tap-highlight-color: transparent;
    }

    .control:disabled {
      cursor: default;
    }

    .control::before {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background-color: var(--_ink-color);
      opacity: 0;
      transform: scale(0.75);
      transition:
        opacity 0.15s ease-out,
        transform 0.15s ease-out;
      pointer-events: none;
    }

    .control:focus-visible::before {
      opacity: 0.18;
      transform: scale(1);
    }

    .control:active::before {
      opacity: 0.24;
      transform: scale(1);
    }

    @media (forced-colors: active) {
      .control:focus-visible {
        outline: 2px solid ButtonText;
        outline-offset: -2px;
      }
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
      fill: currentColor;
      pointer-events: none;
    }
  `;

  @property({ type: String, reflect: true })
  icon: ShopIconName | "" = "";

  @property({ type: String })
  href = "";

  @property({ type: Boolean, reflect: true })
  disabled = false;

  @property({ type: String })
  label = "";

  @property({ type: String, attribute: "aria-label" })
  private _ariaLabelAttr = "";

  render() {
    const accessibleLabel = this.label || this._ariaLabelAttr || nothing;
    const svgIcon = this.icon ? renderIcon(this.icon) : nothing;

    if (this.href && !this.disabled) {
      return html`<a
        class="control"
        href=${this.href}
        aria-label=${accessibleLabel}
      >
        ${svgIcon}
      </a>`;
    }

    return html`<button
      class="control"
      type="button"
      ?disabled=${this.disabled}
      aria-label=${accessibleLabel}
    >
      ${svgIcon}
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-icon-button": ShopIconButton;
  }
}
