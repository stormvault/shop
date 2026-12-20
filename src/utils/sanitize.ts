export const ALLOWED_DESCRIPTION_ELEMENTS = [
  "div",
  "p",
  "br",
  "ul",
  "ol",
  "li",
  "b",
  "strong",
  "i",
  "em",
  "span",
] as const;

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  acute: "\u00b4",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
  bull: "\u2022",
  hellip: "\u2026",
  copy: "\u00a9",
  reg: "\u00ae",
  trade: "\u2122",
};

const ENTITY_PATTERN = /&(?:#(\d+)|#x([0-9a-fA-F]+)|([a-zA-Z][a-zA-Z0-9]*));/g;

interface SanitizerConfigInit {
  elements: string[];
  attributes: string[];
}

interface ElementWithSetHTML extends HTMLElement {
  setHTML?: (
    input: string,
    options?: { sanitizer?: SanitizerConfigInit },
  ) => void;
}

/**
 * Decodes a single layer of HTML entities (such as `&lt;div&gt;` and `&amp;nbsp;`
 * from `data/*.json`) without touching any DOM `innerHTML` or `DOMParser` sink,
 * keeping entity unescaping safe under `require-trusted-types-for 'script'`.
 */
export function unescapeHtmlEntities(encoded: string): string {
  if (!encoded || !encoded.includes("&")) {
    return encoded;
  }

  return encoded.replace(
    ENTITY_PATTERN,
    (
      fullMatch,
      decDigits?: string,
      hexDigits?: string,
      namedEntity?: string,
    ) => {
      if (decDigits !== undefined) {
        const codePoint = Number.parseInt(decDigits, 10);
        return codePoint > 0 && codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : fullMatch;
      }

      if (hexDigits !== undefined) {
        const codePoint = Number.parseInt(hexDigits, 16);
        return codePoint > 0 && codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : fullMatch;
      }

      if (
        namedEntity !== undefined &&
        Object.hasOwn(NAMED_HTML_ENTITIES, namedEntity)
      ) {
        return NAMED_HTML_ENTITIES[namedEntity];
      }

      return fullMatch;
    },
  );
}

/**
 * Fallback sanitizer using dynamic `import('dompurify')` for browsers without
 * native `Element.prototype.setHTML` (such as Safari), enforcing the identical
 * tag-only allowlist and Trusted Types output when supported.
 */
export async function setHTMLWithDOMPurify(
  target: HTMLElement,
  rawHtml: string,
): Promise<void> {
  if (!rawHtml) {
    target.replaceChildren();
    return;
  }

  const { default: DOMPurify } = await import("dompurify");
  const useTrustedTypes = Boolean(window.trustedTypes);

  const allowedTags = [...ALLOWED_DESCRIPTION_ELEMENTS, "#text"];

  if (useTrustedTypes) {
    const trusted = DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: allowedTags,
      ALLOWED_ATTR: [],
      ALLOW_ARIA_ATTR: false,
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: false,
      RETURN_TRUSTED_TYPE: true,
    });
    (target as unknown as { innerHTML: TrustedHTML | string }).innerHTML =
      trusted;
    return;
  }

  target.innerHTML = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: [],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
    RETURN_TRUSTED_TYPE: false,
  });
}

export interface SafeSetHTMLOptions {
  forceFallback?: boolean;
}

/**
 * Safely parses and inserts untrusted HTML into `target`, allowlisting only
 * basic text-formatting elements and stripping all attributes and executable sinks.
 */
export async function safeSetHTML(
  target: HTMLElement,
  rawHtml: string,
  options?: SafeSetHTMLOptions,
): Promise<void> {
  if (!rawHtml) {
    target.replaceChildren();
    return;
  }

  const candidate = target as ElementWithSetHTML;
  if (!options?.forceFallback && typeof candidate.setHTML === "function") {
    try {
      candidate.setHTML(rawHtml, {
        sanitizer: {
          elements: [...ALLOWED_DESCRIPTION_ELEMENTS],
          attributes: [],
        },
      });
      return;
    } catch {
      // Fall back to DOMPurify if the engine exposes a non-standard setHTML signature.
    }
  }

  await setHTMLWithDOMPurify(target, rawHtml);
}
