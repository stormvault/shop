import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { shopButtonStyles } from "./shop-button";
import { shopCheckboxStyles } from "./shop-checkbox";
import { shopCommonStyles } from "./shop-common-styles";
import { shopFormStyles } from "./shop-form-styles";
import "./shop-icons";
import { shopInputStyles } from "./shop-input";
import { shopSelectStyles } from "./shop-select";
import "./shop-spinner";
import type {
  AnnounceDetail,
  CartEntry,
  ChangeSectionDetail,
  CheckoutResponse,
  PropertyChangedDetail,
} from "./types";

export type CheckoutState = "init" | "success" | "error";

export interface ShopCheckoutRoute {
  prefix?: string;
  path?: string;
}

const EXPIRY_MONTHS = [
  { value: "01", label: "Jan" },
  { value: "02", label: "Feb" },
  { value: "03", label: "Mar" },
  { value: "04", label: "Apr" },
  { value: "05", label: "May" },
  { value: "06", label: "Jun" },
  { value: "07", label: "Jul" },
  { value: "08", label: "Aug" },
  { value: "09", label: "Sep" },
  { value: "10", label: "Oct" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dec" },
] as const;

const EXPIRY_YEARS = [
  "2016",
  "2017",
  "2018",
  "2019",
  "2020",
  "2021",
  "2022",
  "2023",
  "2024",
  "2025",
  "2026",
] as const;

export function formatCheckoutPrice(total: number | undefined): string {
  return total === undefined || Number.isNaN(total)
    ? ""
    : `$${total.toFixed(2)}`;
}

export function extractCheckoutRouteState(
  route: ShopCheckoutRoute | undefined,
  subroute: string,
): string {
  if (subroute) {
    return subroute.replace(/^\/+/, "").split("/")[0] ?? "";
  }
  const match = /^\/?([^/]+)/.exec(route?.path ?? "");
  return match ? decodeURIComponent(match[1]!) : "";
}

type ValidatableControl = HTMLInputElement | HTMLSelectElement;

function isValidatableControl(el: Element): el is ValidatableControl {
  return el instanceof HTMLInputElement || el instanceof HTMLSelectElement;
}

@customElement("shop-checkout")
export class ShopCheckout extends LitElement {
  static styles = [
    shopCommonStyles,
    shopButtonStyles,
    shopFormStyles,
    shopInputStyles,
    shopSelectStyles,
    shopCheckboxStyles,
    css`
      .main-frame {
        transition: opacity 0.5s;
      }

      :host([waiting]) .main-frame {
        opacity: 0.1;
      }

      @media (prefers-reduced-motion: reduce) {
        .main-frame {
          transition: none;
        }
      }

      shop-input,
      shop-select {
        font-size: 16px;
      }

      shop-select {
        margin-bottom: 20px;
      }

      shop-spinner {
        position: fixed;
        top: calc(50% - 14px);
        left: calc(50% - 14px);
      }

      .billing-address-picker {
        margin: 28px 0;
        height: 20px;
        display: flex;
        flex-direction: row;
      }

      .billing-address-picker > label {
        margin-left: 12px;
      }

      .grid {
        margin-top: 40px;
        display: flex;
        flex-direction: row;
      }

      .grid > section {
        flex: 1;
      }

      .grid > section:not(:first-child) {
        margin-left: 80px;
      }

      .row {
        display: flex;
        flex-direction: row;
        align-items: flex-end;
      }

      .column {
        display: flex;
        flex-direction: column;
      }

      .row > .flex,
      .input-row > * {
        flex: 1;
      }

      .input-row > *:not(:first-child) {
        margin-left: 8px;
      }

      .shop-select-label {
        line-height: 20px;
      }

      .order-summary-row {
        line-height: 24px;
      }

      .total-row {
        font-weight: 500;
        margin: 30px 0;
      }

      @media (max-width: 767px) {
        .grid {
          display: block;
          margin-top: 0;
        }

        .grid > section:not(:first-child) {
          margin-left: 0;
        }
      }
    `,
  ];

  @property({ attribute: false })
  route: ShopCheckoutRoute | undefined = undefined;

  @property({ type: String })
  subroute = "";

  @property({ type: Number })
  total: number | undefined = undefined;

  @property({ type: String })
  state: CheckoutState = "init";

  @property({ attribute: false })
  cart: CartEntry[] = [];

  @property({ attribute: false })
  response: CheckoutResponse | undefined = undefined;

  @property({ type: Boolean })
  hasBillingAddress = false;

  @property({ type: Boolean, reflect: true })
  visible = false;

  @property({ type: Boolean, reflect: true })
  waiting = false;

  /** Simulated demo submission delay in milliseconds (matches Polymer's 1000ms timeout). */
  @property({ type: Number })
  submitDelayMs = 1000;

  @query("#checkoutForm")
  private _form!: HTMLFormElement | null;

  @query("#billAddress")
  private _billAddress!: HTMLInputElement | null;

  private _validState: CheckoutState | "" = "";
  private _submitTimerId = 0;

  override disconnectedCallback(): void {
    this._clearSubmitTimer();
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("subroute") || changed.has("route")) {
      const requested = changed.has("subroute")
        ? extractCheckoutRouteState(undefined, this.subroute)
        : extractCheckoutRouteState(this.route, "");
      if (
        (requested === "success" || requested === "error") &&
        this._validState === requested
      ) {
        this.state = requested;
        this._validState = "";
      } else {
        this.state = "init";
        this._validState = "";
      }
    }

    if (changed.has("visible") && this.visible) {
      this._clearSubmitTimer();
      this.waiting = false;
      this.hasBillingAddress = false;
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("visible") && this.visible) {
      this._resetFormControls();
      this.dispatchEvent(
        new CustomEvent<ChangeSectionDetail>("change-section", {
          bubbles: true,
          composed: true,
          detail: { title: "Checkout" },
        }),
      );
    }
  }

  /**
   * Resets waiting status, native form values, billing visibility, and ARIA error states.
   */
  reset(): void {
    this._clearSubmitTimer();
    this.waiting = false;
    this.hasBillingAddress = false;
    this._resetFormControls();
  }

  private _resetFormControls(): void {
    const form = this._form;
    if (!form) {
      return;
    }

    form.reset();
    for (const el of Array.from(form.elements)) {
      if (isValidatableControl(el) && el.type !== "checkbox") {
        el.setAttribute("aria-invalid", "false");
        el.removeAttribute("aria-describedby");
      }
    }
  }

  /**
   * Validates all form controls in DOM order, announces & focuses the first invalid field,
   * and returns whether the form is valid.
   */
  validateForm(): boolean {
    const form = this._form;
    if (!form) {
      return false;
    }

    let firstInvalid = false;
    for (const el of Array.from(form.elements)) {
      if (!isValidatableControl(el) || el.type === "checkbox") {
        continue;
      }

      if (el.checkValidity()) {
        this._markControlValid(el);
      } else {
        if (!firstInvalid) {
          const errorMessage = this._getControlErrorMessage(el);
          if (errorMessage) {
            this.dispatchEvent(
              new CustomEvent<AnnounceDetail>("announce", {
                bubbles: true,
                composed: true,
                detail: errorMessage,
              }),
            );
          }
          const scrollTarget = el as HTMLElement & {
            scrollIntoViewIfNeeded?: () => void;
          };
          if (typeof scrollTarget.scrollIntoViewIfNeeded === "function") {
            scrollTarget.scrollIntoViewIfNeeded();
          } else {
            el.scrollIntoView(false);
          }
          el.focus();
          firstInvalid = true;
        }
        this._markControlInvalid(el);
      }
    }

    return !firstInvalid;
  }

  /**
   * Processes a checkout response, clearing `waiting` on both `success` and `error`
   * and transitioning into the guarded state.
   */
  handleResponse(response: CheckoutResponse): void {
    this._clearSubmitTimer();
    this.response = response;
    this.waiting = false;

    if (response.success) {
      this._pushState("success");
      this.reset();
      this.dispatchEvent(
        new CustomEvent<undefined>("clear-cart", {
          bubbles: true,
          composed: true,
        }),
      );
    } else {
      this._pushState("error");
    }
  }

  private _onFormSubmit(event: SubmitEvent): void {
    event.preventDefault();
    this._submit();
  }

  private _submit(): void {
    if (!this.validateForm()) {
      return;
    }

    const form = this._form;
    if (form) {
      // Collect native FormData payload alongside cart items (demo app does not POST externally).
      const payload = new FormData(form);
      for (const entry of this.cart ?? []) {
        payload.append("cartItemsId", entry.item.name);
        payload.append("cartItemsQuantity", String(entry.quantity));
      }
    }

    this.waiting = true;
    this._clearSubmitTimer();
    this._submitTimerId = window.setTimeout(() => {
      this._submitTimerId = 0;
      this.handleResponse({
        success: 1,
        successMessage: "Demo checkout process complete.",
      });
    }, this.submitDelayMs);
  }

  private _pushState(nextState: CheckoutState): void {
    this._validState = nextState;
    this.state = nextState;
    this.subroute = nextState === "init" ? "" : nextState;
    const nextRoute: ShopCheckoutRoute = {
      prefix: this.route?.prefix ?? "/checkout",
      path: `/${nextState}`,
    };
    this.route = nextRoute;
    this.dispatchEvent(
      new CustomEvent<PropertyChangedDetail<ShopCheckoutRoute>>(
        "route-changed",
        {
          detail: { value: nextRoute },
          bubbles: true,
          composed: true,
        },
      ),
    );
  }

  private _toggleBillingAddress(event: Event): void {
    const checkbox = event.currentTarget as HTMLInputElement;
    this.hasBillingAddress = checkbox.checked;
    if (this.hasBillingAddress) {
      void this.updateComplete.then(() => {
        this._billAddress?.focus();
      });
    } else {
      for (const id of ["billAddress", "billCity", "billState", "billZip"]) {
        const input = this.shadowRoot?.querySelector<HTMLInputElement>(
          `#${id}`,
        );
        if (input) {
          this._markControlValid(input);
        }
      }
    }
  }

  private _onControlBlurOrChange(event: Event): void {
    const el = event.currentTarget;
    if (!(el instanceof HTMLElement) || !isValidatableControl(el)) {
      return;
    }
    if (el.checkValidity()) {
      this._markControlValid(el);
    } else {
      this._markControlInvalid(el);
    }
  }

  private _onControlInput(event: Event): void {
    const el = event.currentTarget;
    if (!(el instanceof HTMLElement) || !isValidatableControl(el)) {
      return;
    }
    if (el.getAttribute("aria-invalid") === "true" && el.checkValidity()) {
      this._markControlValid(el);
    }
  }

  private _markControlInvalid(el: ValidatableControl): void {
    el.setAttribute("aria-invalid", "true");
    if (el.id && this.shadowRoot?.querySelector(`#${el.id}Error`)) {
      el.setAttribute("aria-describedby", `${el.id}Error`);
    }
  }

  private _markControlValid(el: ValidatableControl): void {
    el.setAttribute("aria-invalid", "false");
    el.removeAttribute("aria-describedby");
  }

  private _getControlErrorMessage(el: ValidatableControl): string {
    const errorEl = el.id
      ? this.shadowRoot?.querySelector(`#${el.id}Error`)
      : null;
    if (errorEl?.textContent) {
      return errorEl.textContent.trim();
    }
    return el.nextElementSibling?.getAttribute("error-message") ?? "";
  }

  private _getEntryTotal(entry: CartEntry): string {
    return formatCheckoutPrice(entry.quantity * entry.item.price);
  }

  private _clearSubmitTimer(): void {
    if (this._submitTimerId !== 0) {
      window.clearTimeout(this._submitTimerId);
      this._submitTimerId = 0;
    }
  }

  private _renderTextInput(config: {
    id: string;
    label: string;
    errorMessage: string;
    type?: "text" | "email" | "tel";
    pattern?: string;
    required: boolean;
    autocomplete?: string;
    inputmode?: string;
    enterkeyhint?: string;
    labelledBy?: string;
    disableAutoCorrect?: boolean;
  }) {
    const labelId = `${config.id}Label`;
    const errorId = `${config.id}Error`;
    const labelledBy = config.labelledBy
      ? `${labelId} ${config.labelledBy}`
      : undefined;

    return html`<shop-input>
      <input
        type=${config.type ?? "text"}
        id=${config.id}
        name=${config.id}
        pattern=${config.pattern ?? nothing}
        placeholder=${config.label}
        autocomplete=${config.autocomplete ?? nothing}
        inputmode=${config.inputmode ?? nothing}
        enterkeyhint=${config.enterkeyhint ?? nothing}
        autocorrect=${config.disableAutoCorrect ? "off" : nothing}
        autocapitalize=${config.disableAutoCorrect ? "none" : nothing}
        spellcheck=${config.disableAutoCorrect ? "false" : nothing}
        ?required=${config.required}
        aria-invalid="false"
        aria-labelledby=${labelledBy ?? nothing}
        @blur=${this._onControlBlurOrChange}
        @change=${this._onControlBlurOrChange}
        @input=${this._onControlInput}
      />
      <shop-md-decorator
        error-message=${config.errorMessage}
        aria-hidden="true"
      >
        <label id=${labelId} for=${config.id}>${config.label}</label>
        <shop-underline></shop-underline>
      </shop-md-decorator>
      <span class="error-msg" id=${errorId}>${config.errorMessage}</span>
    </shop-input>`;
  }

  override render() {
    const entries = this.cart ?? [];
    const hasItems = entries.length > 0;

    return html`
      <div class="main-frame">
        <div id="pages">
          <div state="init" ?hidden=${this.state !== "init"}>
            <form
              id="checkoutForm"
              method="post"
              action="data/sample_success_response.json"
              enctype="application/x-www-form-urlencoded"
              novalidate
              @submit=${this._onFormSubmit}
            >
              <div class="subsection" ?visible=${!hasItems}>
                <p class="empty-cart">
                  Your <shop-icon icon="shopping-cart"></shop-icon> is empty.
                </p>
              </div>

              <header class="subsection" ?visible=${hasItems}>
                <h1>Checkout</h1>
                <span>Shop is a demo app - form data will not be sent</span>
              </header>

              <div class="subsection grid" ?visible=${hasItems}>
                <section>
                  <h2 id="accountInfoHeading">Account Information</h2>
                  <div class="row input-row">
                    ${this._renderTextInput({
                      id: "accountEmail",
                      label: "Email",
                      errorMessage: "Invalid Email",
                      type: "email",
                      required: true,
                      autocomplete: "email",
                      enterkeyhint: "next",
                      labelledBy: "accountInfoHeading",
                      disableAutoCorrect: true,
                    })}
                  </div>
                  <div class="row input-row">
                    ${this._renderTextInput({
                      id: "accountPhone",
                      label: "Phone Number",
                      errorMessage: "Invalid Phone Number",
                      type: "tel",
                      pattern: "\\d{10,}",
                      required: true,
                      autocomplete: "tel",
                      inputmode: "tel",
                      enterkeyhint: "next",
                      labelledBy: "accountInfoHeading",
                    })}
                  </div>
                  <h2 id="shipAddressHeading">Shipping Address</h2>
                  <div class="row input-row">
                    ${this._renderTextInput({
                      id: "shipAddress",
                      label: "Address",
                      errorMessage: "Invalid Address",
                      pattern: ".{5,}",
                      required: true,
                      autocomplete: "shipping street-address",
                      enterkeyhint: "next",
                      labelledBy: "shipAddressHeading",
                    })}
                  </div>
                  <div class="row input-row">
                    ${this._renderTextInput({
                      id: "shipCity",
                      label: "City",
                      errorMessage: "Invalid City",
                      pattern: ".{2,}",
                      required: true,
                      autocomplete: "shipping address-level2",
                      enterkeyhint: "next",
                      labelledBy: "shipAddressHeading",
                    })}
                  </div>
                  <div class="row input-row">
                    ${this._renderTextInput({
                      id: "shipState",
                      label: "State/Province",
                      errorMessage: "Invalid State/Province",
                      pattern: ".{2,}",
                      required: true,
                      autocomplete: "shipping address-level1",
                      enterkeyhint: "next",
                      labelledBy: "shipAddressHeading",
                    })}
                    ${this._renderTextInput({
                      id: "shipZip",
                      label: "Zip/Postal Code",
                      errorMessage: "Invalid Zip/Postal Code",
                      pattern: ".{4,}",
                      required: true,
                      autocomplete: "shipping postal-code",
                      enterkeyhint: "next",
                      labelledBy: "shipAddressHeading",
                    })}
                  </div>
                  <div class="column">
                    <label
                      id="shipCountryLabel"
                      for="shipCountry"
                      class="shop-select-label"
                      >Country</label
                    >
                    <shop-select>
                      <select
                        id="shipCountry"
                        name="shipCountry"
                        required
                        autocomplete="shipping country"
                        aria-invalid="false"
                        aria-labelledby="shipCountryLabel shipAddressHeading"
                      >
                        <option value="US" selected>United States</option>
                        <option value="CA">Canada</option>
                      </select>
                      <shop-md-decorator aria-hidden="true">
                        <shop-underline></shop-underline>
                      </shop-md-decorator>
                    </shop-select>
                  </div>
                  <h2 id="billAddressHeading">Billing Address</h2>
                  <div class="billing-address-picker">
                    <shop-checkbox>
                      <input
                        type="checkbox"
                        id="setBilling"
                        name="setBilling"
                        .checked=${this.hasBillingAddress}
                        @change=${this._toggleBillingAddress}
                      />
                      <shop-md-decorator aria-hidden="true"></shop-md-decorator>
                    </shop-checkbox>
                    <label for="setBilling"
                      >Use different billing address</label
                    >
                  </div>
                  <div ?hidden=${!this.hasBillingAddress}>
                    <div class="row input-row">
                      ${this._renderTextInput({
                        id: "billAddress",
                        label: "Address",
                        errorMessage: "Invalid Address",
                        pattern: ".{5,}",
                        required: this.hasBillingAddress,
                        autocomplete: "billing street-address",
                        enterkeyhint: "next",
                        labelledBy: "billAddressHeading",
                      })}
                    </div>
                    <div class="row input-row">
                      ${this._renderTextInput({
                        id: "billCity",
                        label: "City",
                        errorMessage: "Invalid City",
                        pattern: ".{2,}",
                        required: this.hasBillingAddress,
                        autocomplete: "billing address-level2",
                        enterkeyhint: "next",
                        labelledBy: "billAddressHeading",
                      })}
                    </div>
                    <div class="row input-row">
                      ${this._renderTextInput({
                        id: "billState",
                        label: "State/Province",
                        errorMessage: "Invalid State/Province",
                        pattern: ".{2,}",
                        required: this.hasBillingAddress,
                        autocomplete: "billing address-level1",
                        enterkeyhint: "next",
                        labelledBy: "billAddressHeading",
                      })}
                      ${this._renderTextInput({
                        id: "billZip",
                        label: "Zip/Postal Code",
                        errorMessage: "Invalid Zip/Postal Code",
                        pattern: ".{4,}",
                        required: this.hasBillingAddress,
                        autocomplete: "billing postal-code",
                        enterkeyhint: "next",
                        labelledBy: "billAddressHeading",
                      })}
                    </div>
                    <div class="column">
                      <label
                        id="billCountryLabel"
                        for="billCountry"
                        class="shop-select-label"
                        >Country</label
                      >
                      <shop-select>
                        <select
                          id="billCountry"
                          name="billCountry"
                          ?required=${this.hasBillingAddress}
                          autocomplete="billing country"
                          aria-invalid="false"
                          aria-labelledby="billCountryLabel billAddressHeading"
                        >
                          <option value="US" selected>United States</option>
                          <option value="CA">Canada</option>
                        </select>
                        <shop-md-decorator aria-hidden="true">
                          <shop-underline></shop-underline>
                        </shop-md-decorator>
                      </shop-select>
                    </div>
                  </div>
                </section>

                <section>
                  <h2>Payment Method</h2>
                  <div class="row input-row">
                    ${this._renderTextInput({
                      id: "ccName",
                      label: "Cardholder Name",
                      errorMessage: "Invalid Cardholder Name",
                      pattern: ".{3,}",
                      required: true,
                      autocomplete: "cc-name",
                      enterkeyhint: "next",
                    })}
                  </div>
                  <div class="row input-row">
                    ${this._renderTextInput({
                      id: "ccNumber",
                      label: "Card Number",
                      errorMessage: "Invalid Card Number",
                      type: "tel",
                      pattern: "[\\d\\s]{15,}",
                      required: true,
                      autocomplete: "cc-number",
                      inputmode: "numeric",
                      enterkeyhint: "next",
                    })}
                  </div>
                  <div class="row input-row">
                    <div class="column">
                      <label for="ccExpMonth">Expiry</label>
                      <shop-select>
                        <select
                          id="ccExpMonth"
                          name="ccExpMonth"
                          required
                          autocomplete="cc-exp-month"
                          aria-invalid="false"
                          aria-label="Expiry month"
                        >
                          ${EXPIRY_MONTHS.map(
                            (month) =>
                              html`<option
                                value=${month.value}
                                ?selected=${month.value === "01"}
                              >
                                ${month.label}
                              </option>`,
                          )}
                        </select>
                        <shop-md-decorator aria-hidden="true">
                          <shop-underline></shop-underline>
                        </shop-md-decorator>
                      </shop-select>
                    </div>
                    <shop-select>
                      <select
                        id="ccExpYear"
                        name="ccExpYear"
                        required
                        autocomplete="cc-exp-year"
                        aria-invalid="false"
                        aria-label="Expiry year"
                      >
                        ${EXPIRY_YEARS.map(
                          (year) =>
                            html`<option
                              value=${year}
                              ?selected=${year === "2016"}
                            >
                              ${year}
                            </option>`,
                        )}
                      </select>
                      <shop-md-decorator aria-hidden="true">
                        <shop-underline></shop-underline>
                      </shop-md-decorator>
                    </shop-select>
                    ${this._renderTextInput({
                      id: "ccCVV",
                      label: "CVV",
                      errorMessage: "Invalid CVV",
                      type: "tel",
                      pattern: "\\d{3,4}",
                      required: true,
                      autocomplete: "cc-csc",
                      inputmode: "numeric",
                      enterkeyhint: "done",
                    })}
                  </div>
                  <h2>Order Summary</h2>
                  ${entries.map(
                    (entry) => html`
                      <div class="row order-summary-row">
                        <div class="flex">${entry.item.title}</div>
                        <div>${this._getEntryTotal(entry)}</div>
                      </div>
                    `,
                  )}
                  <div class="row total-row">
                    <div class="flex">Total</div>
                    <div>${formatCheckoutPrice(this.total)}</div>
                  </div>
                  <shop-button responsive id="submitBox">
                    <button type="submit">Place Order</button>
                  </shop-button>
                </section>
              </div>
            </form>
          </div>

          <header state="success" ?hidden=${this.state !== "success"}>
            <h1>Thank you</h1>
            <p>${this.response?.successMessage ?? ""}</p>
            <shop-button responsive>
              <a href="/">Finish</a>
            </shop-button>
          </header>

          <header state="error" ?hidden=${this.state !== "error"}>
            <h1>We couldn&acute;t process your order</h1>
            <p id="errorMessage">${this.response?.errorMessage ?? ""}</p>
            <shop-button responsive>
              <a href="/checkout">Try again</a>
            </shop-button>
          </header>
        </div>
      </div>

      <shop-spinner ?active=${this.waiting}></shop-spinner>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-checkout": ShopCheckout;
  }
}
