import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-checkout";
import { formatCheckoutPrice, type ShopCheckout } from "../src/shop-checkout";
import type { ShopSpinner } from "../src/shop-spinner";
import type {
  AnnounceDetail,
  CartEntry,
  ChangeSectionDetail,
} from "../src/types";

const cartData: CartEntry[] = [
  {
    item: {
      name: "Men+s+Tech+Shell+Full-Zip",
      title: "Men's Tech Shell Full-Zip",
      category: "mens_outerwear",
      price: 50.2,
      description: "Technical shell.",
      image: "/data/images/10-15068B.jpg",
      largeImage: "/data/images/10-15068A.jpg",
    },
    quantity: 1,
    size: "M",
  },
  {
    item: {
      name: "Ladies+Voyage+Fleece+Jacket",
      title: "Ladies Voyage Fleece Jacket",
      category: "ladies_outerwear",
      price: 48,
      description: "Cozy fleece.",
      image: "/data/images/10-24101B.jpg",
      largeImage: "/data/images/10-24101A.jpg",
    },
    quantity: 1,
    size: "M",
  },
];

function mountStage(): HTMLDivElement {
  document.body.style.margin = "0";
  const stage = document.createElement("div");
  stage.style.fontFamily = "Roboto, Noto, sans-serif";
  stage.style.fontSize = "13px";
  stage.style.lineHeight = "1.5";
  stage.style.color = "#202020";
  stage.style.setProperty("--app-primary-color", "#202020");
  stage.style.setProperty("--app-secondary-color", "#757575");
  stage.style.setProperty("--app-accent-color", "#172C50");
  document.body.append(stage);
  return stage;
}

function fillValidFields(root: ShadowRoot, includeBilling = false): void {
  const values: Record<string, string> = {
    accountEmail: "shopper@example.com",
    accountPhone: "5551234567",
    shipAddress: "1600 Amphitheatre Pkwy",
    shipCity: "Mountain View",
    shipState: "CA",
    shipZip: "94043",
    ccName: "Ada Lovelace",
    ccNumber: "4111 1111 1111 1111",
    ccCVV: "123",
  };
  if (includeBilling) {
    values.billAddress = "100 Main Street";
    values.billCity = "Toronto";
    values.billState = "ON";
    values.billZip = "M5V2T6";
  }
  for (const [id, value] of Object.entries(values)) {
    const input = root.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

describe("shop-checkout", () => {
  let checkout: ShopCheckout;

  beforeEach(async () => {
    await page.viewport(1280, 800);
    const stage = mountStage();
    checkout = document.createElement("shop-checkout");
    stage.append(checkout);
    await checkout.updateComplete;
  });

  afterEach(async () => {
    vi.useRealTimers();
    document.body.innerHTML = "";
    await page.viewport(1280, 800);
  });

  // Ported from master:test/shop-checkout.html (all 4 tests)
  it("total should render correctly", async () => {
    checkout.total = 98.2;
    await checkout.updateComplete;
    const total = checkout
      .shadowRoot!.querySelector(".total-row")!
      .querySelectorAll("div")[1]!;
    expect(total.textContent).toBe(formatCheckoutPrice(checkout.total));
    expect(total.textContent).toBe("$98.20");
  });

  it("order items length should be equal", async () => {
    checkout.cart = cartData;
    await checkout.updateComplete;
    const orderItems =
      checkout.shadowRoot!.querySelectorAll(".order-summary-row");
    expect(orderItems.length).toBe(cartData.length);
  });

  it("checkout form should not be hidden when cart has items", async () => {
    checkout.cart = cartData;
    await checkout.updateComplete;
    const section = checkout.shadowRoot!.querySelector(".subsection.grid")!;
    expect(section.hasAttribute("visible")).toBe(true);
  });

  it("checkout form should not have visible attribute when cart is empty", async () => {
    checkout.cart = [];
    await checkout.updateComplete;
    const section = checkout.shadowRoot!.querySelector(".subsection.grid")!;
    expect(section.hasAttribute("visible")).toBe(false);
  });

  // Validation, ARIA, autofill, billing toggle
  it("initializes aria-invalid='false' with autofill tokens and validates 9 fields (13 with billing) announcing and focusing the first invalid", async () => {
    checkout.cart = cartData;
    checkout.total = 98.2;
    await checkout.updateComplete;

    const root = checkout.shadowRoot!;
    const email = root.querySelector<HTMLInputElement>("#accountEmail")!;
    const phone = root.querySelector<HTMLInputElement>("#accountPhone")!;
    const ccNumber = root.querySelector<HTMLInputElement>("#ccNumber")!;
    const ccCVV = root.querySelector<HTMLInputElement>("#ccCVV")!;

    expect(email.getAttribute("aria-invalid")).toBe("false");
    expect(email.getAttribute("autocomplete")).toBe("email");
    expect(email.getAttribute("autocapitalize")).toBe("none");
    expect(phone.getAttribute("autocomplete")).toBe("tel");
    expect(ccNumber.getAttribute("inputmode")).toBe("numeric");
    expect(ccCVV.getAttribute("inputmode")).toBe("numeric");

    // Submit empty form without billing -> 9 invalid fields
    const announcements: string[] = [];
    checkout.addEventListener("announce", (event) => {
      announcements.push((event as CustomEvent<AnnounceDetail>).detail);
    });

    const submitBtn = root.querySelector<HTMLButtonElement>(
      "#submitBox > button[type='submit']",
    )!;
    submitBtn.click();
    await checkout.updateComplete;

    const invalidWithoutBilling = root.querySelectorAll(
      "[aria-invalid='true']",
    );
    expect(invalidWithoutBilling.length).toBe(9);
    expect(announcements).toEqual(["Invalid Email"]);
    expect(root.activeElement).toBe(email);
    expect(email.getAttribute("aria-describedby")).toBe("accountEmailError");
    const emailError = root.querySelector<HTMLElement>("#accountEmailError")!;
    expect(getComputedStyle(emailError).display).toBe("block");

    // Toggle billing checkbox -> focuses #billAddress and requires 4 extra fields (13 total)
    const setBilling = root.querySelector<HTMLInputElement>("#setBilling")!;
    setBilling.checked = true;
    setBilling.dispatchEvent(new Event("change", { bubbles: true }));
    await checkout.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));

    const billAddress = root.querySelector<HTMLInputElement>("#billAddress")!;
    expect(checkout.hasBillingAddress).toBe(true);
    expect(root.activeElement).toBe(billAddress);

    submitBtn.click();
    await checkout.updateComplete;
    expect(root.querySelectorAll("[aria-invalid='true']").length).toBe(13);
  });

  // Guarded states & simulated submission (success + error waiting reset)
  it("guards direct /checkout/success and /checkout/error routes, handles simulated submission, and resets waiting on both success and error", async () => {
    checkout.cart = cartData;
    checkout.total = 98.2;
    await checkout.updateComplete;

    // Direct unvalidated state subroutes reset back to 'init'
    checkout.route = { prefix: "/checkout", path: "/success" };
    await checkout.updateComplete;
    expect(checkout.state).toBe("init");

    checkout.subroute = "error";
    await checkout.updateComplete;
    expect(checkout.state).toBe("init");

    // Section change & reset on visible
    const sectionSpy = vi.fn();
    checkout.addEventListener("change-section", sectionSpy);
    checkout.visible = true;
    await checkout.updateComplete;
    expect(sectionSpy).toHaveBeenCalledTimes(1);
    expect(
      (sectionSpy.mock.calls[0]![0] as CustomEvent<ChangeSectionDetail>).detail,
    ).toEqual({ title: "Checkout" });

    // Simulated submission with valid inputs -> waiting=true, spinner active -> 1000ms -> success + clear-cart + waiting=false
    vi.useFakeTimers();
    const root = checkout.shadowRoot!;
    fillValidFields(root, false);

    const clearCartSpy = vi.fn();
    checkout.addEventListener("clear-cart", clearCartSpy);

    root
      .querySelector<HTMLButtonElement>("#submitBox > button[type='submit']")!
      .click();
    await checkout.updateComplete;

    expect(checkout.waiting).toBe(true);
    expect(checkout.hasAttribute("waiting")).toBe(true);
    const spinner = root.querySelector<ShopSpinner>("shop-spinner")!;
    expect(spinner.active).toBe(true);

    vi.advanceTimersByTime(1000);
    await checkout.updateComplete;

    expect(checkout.waiting).toBe(false);
    expect(spinner.active).toBe(false);
    expect(checkout.state).toBe("success");
    expect(clearCartSpy).toHaveBeenCalledTimes(1);
    expect(
      root.querySelector<HTMLElement>("header[state='success']")!.hidden,
    ).toBe(false);
    expect(root.querySelector<HTMLInputElement>("#accountEmail")!.value).toBe(
      "",
    );

    // Error response also resets waiting=false (fixes Polymer bug) and renders error UI
    checkout.waiting = true;
    checkout.handleResponse({
      error: 1,
      errorMessage: "Payment declined.",
    });
    await checkout.updateComplete;

    expect(checkout.waiting).toBe(false);
    expect(checkout.state).toBe("error");
    expect(
      root.querySelector<HTMLElement>("header[state='error']")!.hidden,
    ).toBe(false);
    expect(root.querySelector("#errorMessage")!.textContent).toBe(
      "Payment declined.",
    );
  });

  // Layout parity against Polymer baseline metrics
  it("matches Polymer desktop 2-column (410 + 80 + 410) and mobile 1-column layout metrics", async () => {
    checkout.cart = cartData;
    checkout.total = 98.2;
    await checkout.updateComplete;

    const root = checkout.shadowRoot!;
    const sections = Array.from(
      root.querySelectorAll<HTMLElement>(".grid > section"),
    );
    expect(sections.length).toBe(2);
    expect(sections[0]!.getBoundingClientRect().width).toBe(410);
    expect(sections[1]!.getBoundingClientRect().width).toBe(410);
    expect(
      sections[1]!.getBoundingClientRect().left -
        sections[0]!.getBoundingClientRect().right,
    ).toBe(80);
    expect(
      root
        .querySelector<HTMLElement>("#submitBox > button")!
        .getBoundingClientRect().height,
    ).toBe(36);

    await page.viewport(375, 812);
    await new Promise((resolve) => requestAnimationFrame(resolve));

    expect(sections[0]!.getBoundingClientRect().width).toBe(327);
    expect(sections[1]!.getBoundingClientRect().width).toBe(327);
    expect(sections[1]!.getBoundingClientRect().left).toBe(24);
    const mobileSubmit = root
      .querySelector<HTMLElement>("#submitBox > button")!
      .getBoundingClientRect();
    expect(mobileSubmit.width).toBe(375);
    expect(mobileSubmit.height).toBe(64);
  });
});
