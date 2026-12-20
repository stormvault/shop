import { LitElement, css, html } from "lit";
import { customElement } from "lit/decorators.js";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { shopButtonStyles } from "../src/shop-button";
import { shopCommonStyles } from "../src/shop-common-styles";
import { shopFormStyles } from "../src/shop-form-styles";

@customElement("test-common-form-host")
class TestCommonFormHost extends LitElement {
  static styles = [
    shopCommonStyles,
    shopFormStyles,
    shopButtonStyles,
    css`
      .force-flex {
        display: flex;
      }
    `,
  ];

  render() {
    return html`
      <div class="main-frame">
        <header>
          <h1>Checkout</h1>
          <span>Shop is a demo app - form data will not be sent</span>
          <shop-button responsive id="headerResponsiveBtn">
            <a href="/" id="headerResponsiveLink">Finish</a>
          </shop-button>
        </header>
        <div class="subsection" id="hiddenSub">
          <p class="empty-cart">Your cart is empty.</p>
        </div>
        <div class="subsection" id="visibleSub" visible>
          <h2>Account Information</h2>
          <p class="empty-cart" id="emptyCartText">Your cart is empty.</p>
          <div class="force-flex" id="hiddenItem" hidden>Hidden content</div>
          <shop-button id="standardBtnWrapper">
            <a href="/list/mens_outerwear" id="standardLink">Shop Now</a>
          </shop-button>
          <shop-button responsive id="ctaBtnWrapper">
            <button type="button" id="ctaButton">Add to Cart</button>
          </shop-button>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "test-common-form-host": TestCommonFormHost;
  }
}

function mountTokensWrapper(): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.style.fontFamily = "Roboto, Noto, sans-serif";
  wrapper.style.fontSize = "13px";
  wrapper.style.lineHeight = "1.5";
  wrapper.style.setProperty("--app-primary-color", "#202020");
  wrapper.style.setProperty("--app-secondary-color", "#757575");
  wrapper.style.setProperty("--app-accent-color", "#172C50");
  document.body.append(wrapper);
  return wrapper;
}

describe("shopCommonStyles, shopFormStyles, and shopButtonStyles", () => {
  afterEach(async () => {
    document.body.innerHTML = "";
    await page.viewport(1280, 800);
  });

  it("applies common header, [hidden], and responsive <=767px heading styles", async () => {
    await page.viewport(1280, 800);
    const wrapper = mountTokensWrapper();
    const el = document.createElement("test-common-form-host");
    wrapper.append(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const header = root.querySelector("header")!;
    const h1 = root.querySelector("header > h1")!;
    const span = root.querySelector("header > span")!;
    const responsiveBtn = root.querySelector("#headerResponsiveBtn")!;
    const hiddenItem = root.querySelector("#hiddenItem")!;

    expect(getComputedStyle(header).textAlign).toBe("center");
    expect(getComputedStyle(h1).fontSize).toBe("16.9px");
    expect(getComputedStyle(h1).fontWeight).toBe("500");
    expect(getComputedStyle(h1).marginBottom).toBe("4px");
    expect(getComputedStyle(span).fontSize).toBe("12px");
    expect(getComputedStyle(span).color).toBe("rgb(117, 117, 117)");
    expect(getComputedStyle(responsiveBtn).marginTop).toBe("20px");
    expect(getComputedStyle(hiddenItem).display).toBe("none");

    await page.viewport(375, 812);
    expect(getComputedStyle(h1).fontSize).toBe("14.3px");
  });

  it("applies form host, [hidden] host, .main-frame, .subsection, .empty-cart, and h2 styles", async () => {
    await page.viewport(1280, 800);
    const wrapper = mountTokensWrapper();
    const el = document.createElement("test-common-form-host");
    wrapper.append(el);
    await el.updateComplete;

    expect(getComputedStyle(el).display).toBe("block");

    el.setAttribute("hidden", "");
    expect(getComputedStyle(el).display).toBe("none");
    el.removeAttribute("hidden");
    expect(getComputedStyle(el).display).toBe("block");

    const root = el.shadowRoot!;
    const mainFrame = root.querySelector(".main-frame")!;
    const hiddenSub = root.querySelector("#hiddenSub")!;
    const visibleSub = root.querySelector("#visibleSub")!;
    const emptyCart = root.querySelector("#emptyCartText")!;
    const h2 = root.querySelector("h2")!;

    const frameStyle = getComputedStyle(mainFrame);
    expect(frameStyle.maxWidth).toBe("900px");
    expect(frameStyle.paddingTop).toBe("0px");
    expect(frameStyle.paddingRight).toBe("24px");
    expect(frameStyle.paddingBottom).toBe("48px");
    expect(frameStyle.paddingLeft).toBe("24px");
    expect(frameStyle.overflow).toBe("hidden");

    expect(getComputedStyle(hiddenSub).display).toBe("none");
    expect(getComputedStyle(visibleSub).display).toBe("block");

    const emptyStyle = getComputedStyle(emptyCart);
    expect(emptyStyle.textAlign).toBe("center");
    expect(emptyStyle.whiteSpace).toBe("nowrap");
    expect(emptyStyle.color).toBe("rgb(117, 117, 117)");

    expect(getComputedStyle(h2).fontSize).toBe("13px");
  });

  it("styles shop-button on desktop and shop-button[responsive] fixed-bottom CTA on <=767px mobile", async () => {
    await page.viewport(1280, 800);
    const wrapper = mountTokensWrapper();
    const el = document.createElement("test-common-form-host");
    wrapper.append(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const standardWrapper = root.querySelector<HTMLElement>(
      "#standardBtnWrapper",
    )!;
    const standardLink =
      root.querySelector<HTMLAnchorElement>("#standardLink")!;
    const ctaWrapper = root.querySelector<HTMLElement>("#ctaBtnWrapper")!;
    const ctaButton = root.querySelector<HTMLButtonElement>("#ctaButton")!;

    expect(getComputedStyle(standardWrapper).display).toBe("inline-block");
    const desktopLinkStyle = getComputedStyle(standardLink);
    expect(desktopLinkStyle.borderTopWidth).toBe("2px");
    expect(desktopLinkStyle.borderTopStyle).toBe("solid");
    expect(desktopLinkStyle.borderTopColor).toBe("rgb(0, 0, 0)");
    expect(desktopLinkStyle.backgroundColor).toBe("rgb(255, 255, 255)");
    expect(desktopLinkStyle.color).toBe("rgb(32, 32, 32)");
    expect(desktopLinkStyle.fontSize).toBe("14px");
    expect(desktopLinkStyle.fontWeight).toBe("500");
    expect(desktopLinkStyle.paddingTop).toBe("8px");
    expect(desktopLinkStyle.paddingRight).toBe("44px");
    expect(desktopLinkStyle.paddingBottom).toBe("8px");
    expect(desktopLinkStyle.paddingLeft).toBe("44px");
    expect(desktopLinkStyle.textTransform).toBe("uppercase");
    expect(desktopLinkStyle.borderRadius).toBe("0px");

    // Focus state on desktop turns #c5cad3 -> rgb(197, 202, 211)
    standardLink.focus();
    expect(getComputedStyle(standardLink).backgroundColor).toBe(
      "rgb(197, 202, 211)",
    );
    standardLink.blur();

    // Responsive button behaves like normal desktop button above 767px
    expect(getComputedStyle(ctaWrapper).position).toBe("static");
    expect(getComputedStyle(ctaButton).fontSize).toBe("14px");

    // Switch to mobile <=767px
    await page.viewport(375, 812);

    const mobileWrapperStyle = getComputedStyle(ctaWrapper);
    expect(mobileWrapperStyle.position).toBe("fixed");
    expect(mobileWrapperStyle.bottom).toBe("0px");
    expect(mobileWrapperStyle.left).toBe("0px");
    expect(mobileWrapperStyle.right).toBe("0px");
    expect(mobileWrapperStyle.height).toBe("64px");
    expect(mobileWrapperStyle.zIndex).toBe("1");

    const ctaRect = ctaButton.getBoundingClientRect();
    expect(ctaRect.width).toBe(375);
    expect(ctaRect.height).toBe(64);
    expect(ctaRect.top).toBe(748);
    expect(ctaRect.bottom).toBe(812);

    const mobileBtnStyle = getComputedStyle(ctaButton);
    expect(mobileBtnStyle.backgroundColor).toBe("rgb(23, 44, 80)");
    expect(mobileBtnStyle.color).toBe("rgb(255, 255, 255)");
    expect(mobileBtnStyle.borderTopStyle).toBe("none");
    expect(mobileBtnStyle.fontSize).toBe("15px");
    expect(mobileBtnStyle.paddingTop).toBe("20px");

    // Focus state on mobile responsive keeps --app-accent-color
    ctaButton.focus();
    expect(getComputedStyle(ctaButton).backgroundColor).toBe("rgb(23, 44, 80)");
    ctaButton.blur();

    // Non-responsive shop-button remains bordered white inline-block on mobile
    expect(getComputedStyle(standardWrapper).position).toBe("static");
    expect(getComputedStyle(standardLink).backgroundColor).toBe(
      "rgb(255, 255, 255)",
    );
  });
});
