import { afterEach, describe, expect, it } from "vitest";
import type { ShopItem } from "../src/types";
import {
  ALLOWED_DESCRIPTION_ELEMENTS,
  safeSetHTML,
  setHTMLWithDOMPurify,
  unescapeHtmlEntities,
} from "../src/utils/sanitize";

declare global {
  interface Window {
    __shopXssExecuted?: boolean;
  }
}

const MALICIOUS_PAYLOAD = [
  "<div><b>Bold</b> <strong>Strong</strong> <i>Italic</i> <em>Em</em> <span>Span</span><br><p>Para</p><ul><li>Item 1</li></ul><ol><li>Step 1</li></ol></div>",
  "<script>window.__shopXssExecuted = true;</script>",
  '<img src="invalid://x" onerror="window.__shopXssExecuted = true">',
  '<svg onload="window.__shopXssExecuted = true"><path d="M0 0"></path></svg>',
  '<a href="javascript:window.__shopXssExecuted=true" onclick="window.__shopXssExecuted=true">Click me</a>',
  '<iframe src="javascript:window.__shopXssExecuted=true"></iframe>',
  "<style>body { display: none !important; }</style>",
  '<form action="/steal"><input name="cc"></form>',
  '<div onclick="window.__shopXssExecuted=true" onmouseover="window.__shopXssExecuted=true" style="color:red" id="clobber" class="spoof" data-x="1" aria-label="spoof">Clean attributes</div>',
].join("");

function assertSanitizedTree(container: HTMLElement): void {
  expect(window.__shopXssExecuted).toBeUndefined();
  expect(
    container.querySelector(
      "script, img, svg, a, iframe, style, form, input, object, embed",
    ),
  ).toBeNull();

  // Verify every remaining element is in the strict tag allowlist and has 0 attributes
  const allowedSet = new Set<string>(ALLOWED_DESCRIPTION_ELEMENTS);
  for (const el of Array.from(container.querySelectorAll("*"))) {
    expect(allowedSet.has(el.tagName.toLowerCase())).toBe(true);
    expect(el.attributes.length).toBe(0);
  }

  expect(container.querySelector("b")?.textContent).toBe("Bold");
  expect(container.querySelector("strong")?.textContent).toBe("Strong");
  expect(container.querySelector("i")?.textContent).toBe("Italic");
  expect(container.querySelector("em")?.textContent).toBe("Em");
  expect(container.querySelector("span")?.textContent).toBe("Span");
  expect(container.querySelector("p")?.textContent).toBe("Para");
  expect(container.querySelector("ul > li")?.textContent).toBe("Item 1");
  expect(container.querySelector("ol > li")?.textContent).toBe("Step 1");
  expect(container.textContent).toContain("Clean attributes");
  expect(container.textContent).not.toContain("window.__shopXssExecuted");
}

describe("unescapeHtmlEntities and safeSetHTML", () => {
  afterEach(() => {
    delete window.__shopXssExecuted;
    document.body.innerHTML = "";
  });

  it("decodes single-pass HTML entities without double-unescaping nested entities", () => {
    expect(
      unescapeHtmlEntities(
        "Tech shell.&amp;nbsp;&lt;div&gt;&lt;br&gt;&lt;/div&gt;Android &amp;amp; Co &#39;&#x27;",
      ),
    ).toBe("Tech shell.&nbsp;<div><br></div>Android &amp; Co ''");

    // Double-encoded script tag must decode only one layer (remain entity-escaped)
    expect(unescapeHtmlEntities("&amp;lt;script&amp;gt;")).toBe(
      "&lt;script&gt;",
    );
    expect(unescapeHtmlEntities("")).toBe("");
  });

  it("sanitizes XSS payloads via native Sanitizer API path (safeSetHTML)", async () => {
    const target = document.createElement("div");
    document.body.append(target);

    await safeSetHTML(target, MALICIOUS_PAYLOAD);
    assertSanitizedTree(target);

    // Clearing with empty string removes all children safely
    await safeSetHTML(target, "");
    expect(target.childNodes.length).toBe(0);
  });

  it("sanitizes XSS payloads identically via DOMPurify fallback path across repeated calls", async () => {
    const target1 = document.createElement("div");
    const target2 = document.createElement("div");
    document.body.append(target1, target2);

    await setHTMLWithDOMPurify(target1, MALICIOUS_PAYLOAD);
    assertSanitizedTree(target1);

    // Second call verifies cached TrustedTypes 'dompurify' policy reuse does not throw
    await safeSetHTML(target2, MALICIOUS_PAYLOAD, { forceFallback: true });
    assertSanitizedTree(target2);
  });

  it("falls back seamlessly to DOMPurify if Element.prototype.setHTML throws", async () => {
    const target = document.createElement("div") as HTMLElement & {
      setHTML?: () => void;
    };
    target.setHTML = () => {
      throw new TypeError("Incompatible draft setHTML options");
    };
    document.body.append(target);

    await safeSetHTML(target, MALICIOUS_PAYLOAD);
    assertSanitizedTree(target);
  });

  it("renders real catalog product descriptions from /data/mens_outerwear.json faithfully", async () => {
    const response = await fetch("/data/mens_outerwear.json");
    expect(response.ok).toBe(true);
    const items = (await response.json()) as ShopItem[];
    expect(items.length).toBeGreaterThan(0);

    const firstItem = items[0];
    expect(firstItem.name).toBe("Men+s+Tech+Shell+Full-Zip");

    const descNative = document.createElement("p");
    const descFallback = document.createElement("p");
    document.body.append(descNative, descFallback);

    const unescaped = unescapeHtmlEntities(firstItem.description);
    await safeSetHTML(descNative, unescaped);
    await safeSetHTML(descFallback, unescaped, { forceFallback: true });

    expect(descNative.querySelectorAll("ul > li").length).toBe(5);
    expect(descNative.textContent).toContain("Features:");
    expect(descNative.textContent).toContain("100% polyester.");
    // Native Sanitizer API and DOMPurify fallback produce identical sanitized markup
    expect(descNative.innerHTML).toBe(descFallback.innerHTML);
  });
});
