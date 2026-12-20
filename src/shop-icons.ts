import { LitElement, css, html, nothing, svg, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";

export const SHOP_ICON_PATHS = {
  "arrow-back": "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  menu: "M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z",
  "shopping-cart":
    "M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49c.08-.14.12-.31.12-.48 0-.55-.45-1-1-1H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z",
  close:
    "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  "perm-scan-wifi":
    "M12 3C6.95 3 3.15 4.85 0 7.23L12 22 24 7.25C20.85 4.87 17.05 3 12 3zm1 13h-2v-6h2v6zm-2-8V6h2v2h-2z",
  error:
    "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z",
} as const;

export type ShopIconName = keyof typeof SHOP_ICON_PATHS;

function resolveIconPath(name: string): string | undefined {
  const normalized = name.startsWith("icons:") ? name.slice(6) : name;
  return (SHOP_ICON_PATHS as Record<string, string | undefined>)[normalized];
}

export function renderIcon(
  name: ShopIconName | string,
  size = 24,
): TemplateResult | typeof nothing {
  const pathData = resolveIconPath(name);
  if (!pathData) {
    return nothing;
  }

  return html`<svg
    viewBox="0 0 24 24"
    width=${size}
    height=${size}
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
  >
    ${svg`<path d=${pathData}></path>`}
  </svg>`;
}

@customElement("shop-icon")
export class ShopIcon extends LitElement {
  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      position: relative;
      vertical-align: middle;
      fill: currentColor;
      stroke: none;
      width: 24px;
      height: 24px;
    }

    :host([hidden]) {
      display: none !important;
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

  connectedCallback(): void {
    super.connectedCallback();
    if (!this.hasAttribute("aria-hidden")) {
      this.setAttribute("aria-hidden", "true");
    }
  }

  render() {
    return this.icon ? renderIcon(this.icon) : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-icon": ShopIcon;
  }
}
