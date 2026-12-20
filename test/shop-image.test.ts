import { LitElement, css, html } from "lit";
import { customElement } from "lit/decorators.js";
import { afterEach, describe, expect, it } from "vitest";
import { CATEGORY_LIST } from "../src/shop-category-data";
import { SHOP_IMAGE_ERROR_SVG, ShopImage } from "../src/shop-image";

@customElement("test-hero-image-host")
class TestHeroImageHost extends LitElement {
  static styles = css`
    shop-image {
      width: 375px;
      height: 240px;
    }

    shop-image::part(img) {
      left: -9999px;
      right: -9999px;
      max-width: none;
    }
  `;

  render() {
    return html`<shop-image
      id="hero"
      src="/images/mens_outerwear.jpg"
      alt="Men's Outerwear"
      placeholder-img=${CATEGORY_LIST[0].placeholder}
      fetchpriority="high"
      loading="lazy"
    ></shop-image>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "test-hero-image-host": TestHeroImageHost;
  }
}

function waitForImgLoad(img: HTMLImageElement): Promise<void> {
  if (img.complete && img.naturalWidth > 0 && img.hasAttribute("data-loaded")) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const onLoad = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Unexpected img error"));
    };
    const cleanup = () => {
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", onError);
    };
    img.addEventListener("load", onLoad);
    img.addEventListener("error", onError);
  });
}

describe("shop-image", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("applies LQIP background, fades img opacity to 1 on load, and resets opacity on src swap", async () => {
    const el = document.createElement("shop-image");
    expect(el).toBeInstanceOf(ShopImage);
    el.style.width = "300px";
    el.style.height = "300px";
    el.alt = "Men's Tech Shell";
    el.placeholderImg = CATEGORY_LIST[0].placeholder;
    document.body.append(el);
    await el.updateComplete;

    expect(el.style.backgroundImage).toContain("data:image/jpeg;base64,");
    const img = el.shadowRoot!.querySelector<HTMLImageElement>("#img")!;
    // Empty initial src omits src attribute so skeleton state does not fire error
    expect(img.hasAttribute("src")).toBe(false);
    expect(getComputedStyle(img).opacity).toBe("0");

    // Set real catalog image src and wait for load
    el.src = "/data/images/10-15068B.jpg";
    await el.updateComplete;
    await waitForImgLoad(img);
    await el.updateComplete;

    expect(img.hasAttribute("data-loaded")).toBe(true);
    expect(getComputedStyle(img).transitionDuration).toBe("0.5s");
    expect(img.getAttribute("alt")).toBe("Men's Tech Shell");
    expect(img.getAttribute("decoding")).toBe("async");

    // Swapping src resets data-loaded synchronously before new load completes
    el.src = "";
    await el.updateComplete;
    expect(img.hasAttribute("data-loaded")).toBe(false);
    expect(img.hasAttribute("src")).toBe(false);
    expect(getComputedStyle(img).opacity).toBe("0");

    // [hidden] hides host
    el.setAttribute("hidden", "");
    expect(getComputedStyle(el).display).toBe("none");
  });

  it("falls back to inline grey Material photo SVG on error only when placeholderImg is absent", async () => {
    const withoutPlaceholder = document.createElement("shop-image");
    withoutPlaceholder.alt = "Missing item";
    withoutPlaceholder.src = "http://127.0.0.1:1/missing.jpg";
    document.body.append(withoutPlaceholder);
    await withoutPlaceholder.updateComplete;

    const img1 =
      withoutPlaceholder.shadowRoot!.querySelector<HTMLImageElement>("#img")!;
    await new Promise<void>((resolve) => {
      const check = () => {
        if (
          img1.getAttribute("src") === SHOP_IMAGE_ERROR_SVG &&
          img1.hasAttribute("data-loaded")
        ) {
          resolve();
        } else {
          window.setTimeout(check, 10);
        }
      };
      check();
    });

    expect(img1.getAttribute("src")).toBe(SHOP_IMAGE_ERROR_SVG);
    expect(img1.naturalWidth).toBeGreaterThan(0);

    // With placeholderImg set, error keeps LQIP background without replacing src with SVG fallback
    const withPlaceholder = document.createElement("shop-image");
    withPlaceholder.alt = "Hero banner";
    withPlaceholder.placeholderImg = CATEGORY_LIST[0].placeholder;
    withPlaceholder.src = "http://127.0.0.1:1/missing-hero.jpg";
    document.body.append(withPlaceholder);
    await withPlaceholder.updateComplete;

    const img2 =
      withPlaceholder.shadowRoot!.querySelector<HTMLImageElement>("#img")!;
    if (!(img2.complete && img2.naturalWidth === 0)) {
      await new Promise<void>((resolve) => {
        img2.addEventListener("error", () => resolve(), { once: true });
      });
    }
    await withPlaceholder.updateComplete;
    expect(img2.getAttribute("src")).not.toBe(SHOP_IMAGE_ERROR_SVG);
  });

  it("supports ::part(img) hero centering and omits loading='lazy' when fetchPriority='high'", async () => {
    const host = document.createElement("test-hero-image-host");
    document.body.append(host);
    await host.updateComplete;

    const hero = host.shadowRoot!.querySelector<ShopImage>("#hero")!;
    await hero.updateComplete;
    const img = hero.shadowRoot!.querySelector<HTMLImageElement>("#img")!;

    expect(img.getAttribute("part")).toBe("img");
    expect(img.getAttribute("fetchpriority")).toBe("high");
    // Must omit loading="lazy" when fetchPriority === "high"
    expect(img.hasAttribute("loading")).toBe(false);

    const imgStyle = getComputedStyle(img);
    expect(imgStyle.left).toBe("-9999px");
    expect(imgStyle.right).toBe("-9999px");
    expect(imgStyle.maxWidth).toBe("none");

    // Below-the-fold lazy image without high fetchpriority forwards loading="lazy"
    const lazyEl = document.createElement("shop-image");
    lazyEl.loading = "lazy";
    lazyEl.src = "/images/ladies_outerwear.jpg";
    document.body.append(lazyEl);
    await lazyEl.updateComplete;
    const lazyImg = lazyEl.shadowRoot!.querySelector<HTMLImageElement>("#img")!;
    expect(lazyImg.getAttribute("loading")).toBe("lazy");
  });
});
