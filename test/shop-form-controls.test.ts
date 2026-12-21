import { LitElement, css, html } from "lit";
import { customElement } from "lit/decorators.js";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { shopCheckboxStyles } from "../src/shop-checkbox";
import { shopInputStyles } from "../src/shop-input";
import { shopSelectStyles } from "../src/shop-select";

@customElement("test-form-controls-host")
class TestFormControlsHost extends LitElement {
  static styles = [
    shopInputStyles,
    shopSelectStyles,
    shopCheckboxStyles,
    css`
      :host {
        display: block;
        width: 410px;
      }

      :host([no-transitions]) *,
      :host([no-transitions]) *::before,
      :host([no-transitions]) *::after {
        transition: none !important;
      }

      shop-input,
      shop-select {
        display: block;
        width: 100%;
        font-size: 16px;
      }
    `,
  ];

  render() {
    return html`
      <form novalidate>
        <shop-input id="emailWrap">
          <input
            type="email"
            id="accountEmail"
            name="accountEmail"
            placeholder="Email"
            required
            aria-invalid="false"
            aria-labelledby="accountEmailLabel"
          />
          <shop-md-decorator error-message="Invalid Email" aria-hidden="true">
            <label id="accountEmailLabel">Email</label>
            <shop-underline></shop-underline>
          </shop-md-decorator>
          <span class="error-msg" id="accountEmailError">Invalid Email</span>
        </shop-input>

        <shop-input id="fallbackWrap">
          <input
            type="text"
            id="fallbackInput"
            placeholder="City"
            required
            aria-invalid="false"
            aria-labelledby="fallbackLabel"
          />
          <shop-md-decorator error-message="Invalid City" aria-hidden="true">
            <label id="fallbackLabel">City</label>
            <shop-underline></shop-underline>
          </shop-md-decorator>
        </shop-input>

        <shop-select id="countryWrap">
          <label prefix>Country:</label>
          <select id="shipCountry" aria-label="Country">
            <option value="US" selected>United States</option>
            <option value="CA">Canada</option>
          </select>
          <shop-md-decorator aria-hidden="true">
            <shop-underline></shop-underline>
          </shop-md-decorator>
        </shop-select>

        <div class="checkbox-row">
          <shop-checkbox id="billingCheckbox">
            <input type="checkbox" id="setBilling" name="setBilling" />
            <shop-md-decorator aria-hidden="true"></shop-md-decorator>
          </shop-checkbox>
          <label for="setBilling">Use different billing address</label>
        </div>
      </form>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "test-form-controls-host": TestFormControlsHost;
  }
}

function mountHost(): TestFormControlsHost {
  const wrapper = document.createElement("div");
  wrapper.style.fontFamily = "Roboto, Noto, sans-serif";
  wrapper.style.fontSize = "13px";
  wrapper.style.lineHeight = "1.5";
  wrapper.style.color = "#202020";
  wrapper.style.setProperty("--app-primary-color", "#202020");
  wrapper.style.setProperty("--app-secondary-color", "#757575");
  wrapper.style.setProperty("--app-accent-color", "#172C50");
  const host = document.createElement("test-form-controls-host");
  wrapper.append(host);
  document.body.append(wrapper);
  return host;
}

describe("shopInputStyles, shopSelectStyles, and shopCheckboxStyles", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("styles shop-input floating label, underline, accessible .error-msg, and ::after fallback", async () => {
    const host = mountHost();
    await host.updateComplete;
    const root = host.shadowRoot!;

    const emailWrap = root.querySelector<HTMLElement>("#emailWrap")!;
    const emailInput = root.querySelector<HTMLInputElement>("#accountEmail")!;
    const emailDecorator =
      emailWrap.querySelector<HTMLElement>("shop-md-decorator")!;
    const emailLabel = emailWrap.querySelector<HTMLElement>("label")!;
    const emailUnderline =
      emailWrap.querySelector<HTMLElement>("shop-underline")!;
    const emailError = emailWrap.querySelector<HTMLElement>(".error-msg")!;

    // Verify exact Polymer transition timings before disabling transitions for end-state assertions
    expect(getComputedStyle(emailLabel).transitionDuration).toBe("0.15s");
    expect(getComputedStyle(emailUnderline).transitionDuration).toBe("0.2s");
    host.setAttribute("no-transitions", "");

    // Resting state: 1px #ccc border, opacity 0.62 label (#757575 = 4.68:1 WCAG AA) at -1.9em (-30.4px at 16px), collapsed underline, hidden error
    expect(getComputedStyle(emailDecorator).borderTopColor).toBe(
      "rgb(204, 204, 204)",
    );
    expect(getComputedStyle(emailDecorator).borderTopWidth).toBe("1px");
    expect(getComputedStyle(emailLabel).opacity).toBe("0.62");
    expect(getComputedStyle(emailLabel).transform).toBe(
      "matrix(1, 0, 0, 1, 0, -30.4)",
    );
    expect(getComputedStyle(emailUnderline).transform).toBe(
      "matrix(0, 0, 0, 1, 0, 0)",
    );
    expect(getComputedStyle(emailError).display).toBe("none");
    expect(getComputedStyle(emailDecorator, "::after").display).toBe("none");

    const baseWrapHeight = emailWrap.getBoundingClientRect().height;

    // Invalid state via aria-invalid="true":not(:valid)
    emailInput.setAttribute("aria-invalid", "true");
    emailInput.focus();

    expect(getComputedStyle(emailLabel).color).toBe("rgb(221, 44, 0)");
    expect(getComputedStyle(emailLabel).opacity).toBe("1");
    expect(getComputedStyle(emailLabel).transform).toBe(
      "matrix(0.8, 0, 0, 0.8, 0, -54.4)",
    );
    expect(getComputedStyle(emailUnderline).backgroundColor).toBe(
      "rgb(221, 44, 0)",
    );
    expect(getComputedStyle(emailUnderline).transform).toBe(
      "matrix(1, 0, 0, 1, 0, 0)",
    );
    expect(getComputedStyle(emailError).display).toBe("block");
    expect(getComputedStyle(emailError).color).toBe("rgb(221, 44, 0)");
    expect(getComputedStyle(emailError).fontSize).toBe("10.4px");
    // ::after fallback remains suppressed when .error-msg child is present
    expect(getComputedStyle(emailDecorator, "::after").display).toBe("none");
    // Out-of-flow absolute positioning preserves exact shop-input box height
    expect(emailWrap.getBoundingClientRect().height).toBe(baseWrapHeight);

    // Valid input clears error state and keeps floating label
    emailInput.value = "shop@example.com";
    emailInput.setAttribute("aria-invalid", "false");
    emailInput.blur();

    expect(getComputedStyle(emailError).display).toBe("none");
    expect(getComputedStyle(emailLabel).opacity).toBe("1");
    expect(getComputedStyle(emailLabel).transform).toBe(
      "matrix(0.8, 0, 0, 0.8, 0, -54.4)",
    );
    expect(getComputedStyle(emailLabel).color).toBe("rgb(32, 32, 32)");

    // Fallback ::after activates ONLY when no .error-msg element is present
    const fallbackWrap = root.querySelector<HTMLElement>("#fallbackWrap")!;
    const fallbackInput =
      root.querySelector<HTMLInputElement>("#fallbackInput")!;
    const fallbackDecorator =
      fallbackWrap.querySelector<HTMLElement>("shop-md-decorator")!;

    expect(getComputedStyle(fallbackDecorator, "::after").display).toBe("none");
    fallbackInput.setAttribute("aria-invalid", "true");
    expect(getComputedStyle(fallbackDecorator, "::after").display).toBe(
      "block",
    );
    expect(getComputedStyle(fallbackDecorator, "::after").fontSize).toBe(
      "10.4px",
    );
    expect(getComputedStyle(fallbackDecorator, "::after").color).toBe(
      "rgb(221, 44, 0)",
    );
  });

  it("styles shop-input :user-invalid state after real user interaction", async () => {
    const host = mountHost();
    host.setAttribute("no-transitions", "");
    await host.updateComplete;
    const root = host.shadowRoot!;

    const emailWrap = root.querySelector<HTMLElement>("#emailWrap")!;
    const emailInput = root.querySelector<HTMLInputElement>("#accountEmail")!;
    const emailLabel = emailWrap.querySelector<HTMLElement>("label")!;
    const emailError = emailWrap.querySelector<HTMLElement>(".error-msg")!;

    await userEvent.click(emailInput);
    await userEvent.keyboard("not-an-email");
    await userEvent.tab();

    expect(emailInput.matches(":user-invalid")).toBe(true);
    expect(getComputedStyle(emailLabel).color).toBe("rgb(221, 44, 0)");
    expect(getComputedStyle(emailError).display).toBe("block");
  });

  it("styles shop-select native select, caret, animated underline, and [prefix]", async () => {
    const host = mountHost();
    host.setAttribute("no-transitions", "");
    await host.updateComplete;
    const root = host.shadowRoot!;

    const countryWrap = root.querySelector<HTMLElement>("#countryWrap")!;
    const select = root.querySelector<HTMLSelectElement>("#shipCountry")!;
    const decorator =
      countryWrap.querySelector<HTMLElement>("shop-md-decorator")!;
    const underline = countryWrap.querySelector<HTMLElement>("shop-underline")!;
    const prefix = countryWrap.querySelector<HTMLElement>("[prefix]")!;

    expect(getComputedStyle(select).appearance).toBe("none");
    expect(getComputedStyle(select).fontSize).toBe("16px");
    expect(getComputedStyle(select).fontWeight).toBe("300");
    expect(getComputedStyle(decorator).borderTopWidth).toBe("1px");
    expect(getComputedStyle(decorator).borderTopColor).toBe(
      "rgb(204, 204, 204)",
    );
    expect(getComputedStyle(underline).transform).toBe(
      "matrix(0, 0, 0, 1, 0, 0)",
    );

    select.focus();
    expect(getComputedStyle(underline).transform).toBe(
      "matrix(1, 0, 0, 1, 0, 0)",
    );
    select.blur();

    const caretStyle = getComputedStyle(decorator, "::after");
    expect(caretStyle.display).toBe("block");
    expect(caretStyle.pointerEvents).toBe("none");
    expect(caretStyle.right).toBe("8px");

    const prefixStyle = getComputedStyle(prefix);
    expect(prefixStyle.position).toBe("absolute");
    expect(prefixStyle.left).toBe("0px");
    expect(prefixStyle.lineHeight).toBe("16px");
    expect(prefixStyle.pointerEvents).toBe("none");
  });

  it("styles shop-checkbox 18x18 box, checked SVG overlay, and :focus-visible halo", async () => {
    const host = mountHost();
    host.setAttribute("no-transitions", "");
    await host.updateComplete;
    const root = host.shadowRoot!;

    const checkboxWrap = root.querySelector<HTMLElement>("#billingCheckbox")!;
    const checkboxInput = root.querySelector<HTMLInputElement>("#setBilling")!;
    const decorator =
      checkboxWrap.querySelector<HTMLElement>("shop-md-decorator")!;

    const rect = checkboxWrap.getBoundingClientRect();
    expect(rect.width).toBe(18);
    expect(rect.height).toBe(18);

    const wrapStyle = getComputedStyle(checkboxWrap);
    expect(wrapStyle.width).toBe("14px");
    expect(wrapStyle.height).toBe("14px");
    expect(wrapStyle.borderTopWidth).toBe("2px");
    expect(wrapStyle.borderTopColor).toBe("rgb(23, 44, 80)");
    expect(wrapStyle.borderRadius).toBe("2px");

    expect(getComputedStyle(checkboxInput).opacity).toBe("0");
    expect(getComputedStyle(decorator, "::after").opacity).toBe("0");

    checkboxInput.checked = true;
    expect(getComputedStyle(decorator, "::after").opacity).toBe("1");
    expect(getComputedStyle(decorator, "::after").backgroundImage).toContain(
      "data:image/svg+xml",
    );

    // Trigger real keyboard focus-visible on the checkbox via Tab from select
    const select = root.querySelector<HTMLSelectElement>("#shipCountry")!;
    select.focus();
    await userEvent.tab();
    expect(checkboxInput.matches(":focus-visible")).toBe(true);
    expect(getComputedStyle(decorator, "::before").transform).toBe(
      "matrix(1, 0, 0, 1, 0, 0)",
    );
  });
});
