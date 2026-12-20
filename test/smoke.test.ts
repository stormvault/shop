import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { afterEach, describe, expect, it } from "vitest";

@customElement("shop-smoke-test")
class ShopSmokeTest extends LitElement {
  static styles = css`
    :host {
      display: block;
    }

    p {
      color: rgb(32, 32, 32);
      font-size: 16px;
    }
  `;

  @property({ type: String })
  label = "SHOP";

  render() {
    return html`<p data-testid="label">${this.label}</p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-smoke-test": ShopSmokeTest;
  }
}

describe("Lit v3 browser smoke test", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders Shadow DOM, applies adoptedStyleSheets, and reacts to property updates", async () => {
    const el = document.createElement("shop-smoke-test");
    document.body.append(el);
    await el.updateComplete;

    expect(el.shadowRoot).not.toBeNull();
    expect(el.shadowRoot!.adoptedStyleSheets.length).toBeGreaterThan(0);

    const paragraph = el.shadowRoot!.querySelector('p[data-testid="label"]');
    expect(paragraph).not.toBeNull();
    expect(paragraph!.textContent).toBe("SHOP");
    expect(getComputedStyle(paragraph!).color).toBe("rgb(32, 32, 32)");

    el.label = "Lit v3 Ready";
    await el.updateComplete;

    expect(paragraph!.textContent).toBe("Lit v3 Ready");
  });
});
