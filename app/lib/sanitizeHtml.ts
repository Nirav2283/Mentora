/**
 * Zero-dependency allow-list HTML sanitizer for email center editors & previews.
 * Safe in both Node.js server routes and React client components.
 * Strips dangerous tags, event handlers, javascript:/vbscript:/data: URLs, and unsafe styles.
 */

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "div",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "hr",
  "a",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "code",
  "pre",
  "small",
]);

const DROP_WITH_CONTENT_RE =
  /<\s*(script|style|iframe|object|embed|svg|math|form|input|textarea|button|select|noscript|template|link|meta|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

const VOID_DROP_RE =
  /<\s*(script|style|iframe|object|embed|svg|math|form|input|textarea|button|select|noscript|template|link|meta|base)\b[^>]*\/?>/gi;

const COMMENT_RE = /<!--[\s\S]*?-->/g;

function sanitizeUrl(rawUrl: string): string | null {
  const cleaned = rawUrl
    .replace(/[\u0000-\u001f\u007f\s]+/g, "")
    .toLowerCase();
  if (
    cleaned.startsWith("http://") ||
    cleaned.startsWith("https://") ||
    cleaned.startsWith("mailto:") ||
    cleaned.startsWith("tel:") ||
    cleaned.startsWith("#") ||
    cleaned.startsWith("/")
  ) {
    return rawUrl.trim();
  }
  // Allow safe merge variables like {{ActivationLink}} or {{Website}}
  if (/^\{\{?[a-zA-Z0-9_]+\}?\}$/.test(rawUrl.trim())) {
    return rawUrl.trim();
  }
  return null;
}

function sanitizeInlineStyle(rawStyle: string): string | null {
  const allowedProps = new Set([
    "color",
    "background-color",
    "font-size",
    "font-weight",
    "font-style",
    "text-align",
    "text-decoration",
    "margin",
    "margin-top",
    "margin-bottom",
    "margin-left",
    "margin-right",
    "padding",
    "padding-top",
    "padding-bottom",
    "padding-left",
    "padding-right",
    "border",
    "border-top",
    "border-bottom",
    "border-radius",
    "line-height",
  ]);

  const kept: string[] = [];
  for (const decl of rawStyle.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!allowedProps.has(prop)) continue;
    if (/url\s*\(|expression\s*\(|javascript:|behavior:|@import|position\s*:/i.test(val)) {
      continue;
    }
    kept.push(`${prop}: ${val}`);
  }
  return kept.length > 0 ? kept.join("; ") : null;
}

function sanitizeAttributes(tagName: string, rawAttrs: string): string {
  if (!rawAttrs.trim()) return "";
  const attrRe =
    /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const out: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = attrRe.exec(rawAttrs)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";

    // Always drop event handlers and srcdoc/formaction
    if (name.startsWith("on") || name === "srcdoc" || name === "formaction") {
      continue;
    }

    if (tagName === "a" && name === "href") {
      const safe = sanitizeUrl(value);
      if (safe) out.push(`href="${safe.replace(/"/g, "&quot;")}"`);
      continue;
    }

    if (tagName === "a" && name === "target") {
      if (value === "_blank") {
        out.push(`target="_blank"`, `rel="noopener noreferrer"`);
      }
      continue;
    }

    if (name === "style") {
      const safeStyle = sanitizeInlineStyle(value);
      if (safeStyle) out.push(`style="${safeStyle.replace(/"/g, "&quot;")}"`);
      continue;
    }

    if (name === "class") {
      const safeClass = value.replace(/[^a-zA-Z0-9_\-\s:/[\].]/g, "").trim();
      if (safeClass) out.push(`class="${safeClass}"`);
      continue;
    }

    if (
      (tagName === "table" || tagName === "td" || tagName === "th") &&
      (name === "colspan" || name === "rowspan" || name === "align" || name === "width" || name === "cellpadding" || name === "cellspacing" || name === "border")
    ) {
      if (/^[a-zA-Z0-9%]+$/.test(value)) {
        out.push(`${name}="${value}"`);
      }
    }
  }

  return out.length > 0 ? ` ${out.join(" ")}` : "";
}

/**
 * Sanitizes rich HTML for safe rendering in previews and outbound HTML emails.
 */
export function sanitizeEmailHtml(html: string | null | undefined): string {
  if (!html || typeof html !== "string") return "";

  let cleaned = html
    .replace(COMMENT_RE, "")
    .replace(DROP_WITH_CONTENT_RE, "")
    .replace(VOID_DROP_RE, "");

  // Process remaining tags strictly against ALLOWED_TAGS
  cleaned = cleaned.replace(
    /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g,
    (_full, slash: string, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        return "";
      }
      if (slash) {
        return tag === "br" || tag === "hr" ? "" : `</${tag}>`;
      }
      const attrs = sanitizeAttributes(tag, rawAttrs || "");
      return tag === "br" || tag === "hr" ? `<${tag}${attrs} />` : `<${tag}${attrs}>`;
    }
  );

  return cleaned;
}
