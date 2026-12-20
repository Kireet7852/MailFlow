import type { EmailLink } from '../types/mailflow';

const ALLOWED_URL_PROTOCOLS = ['https:', 'http:', 'mailto:', 'tel:'];

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (match) => {
      return HTML_ENTITY_MAP[match.toLowerCase()] ?? match;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

/**
 * Validates and normalizes hyperlink URLs. Rejects unsafe protocols such as javascript: or data:.
 */
export function normalizeUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  // Block dangerous control characters or schemes explicitly
  const withoutControlChars = trimmed.replace(/[\u0000-\u001F\u007F]/g, '');
  const lower = withoutControlChars.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return null;
  }

  let candidate = withoutControlChars;
  const hasExplicitScheme = /^[a-z][a-z0-9+.-]*:/i.test(candidate);
  if (!hasExplicitScheme) {
    if (candidate.includes('@') && !candidate.includes('/')) {
      candidate = `mailto:${candidate}`;
    } else {
      candidate = `https://${candidate}`;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (!ALLOWED_URL_PROTOCOLS.includes(parsed.protocol)) {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

interface ParsedAttr {
  href?: string;
  style?: string;
}

function parseAttributes(attrString: string): ParsedAttr {
  const result: ParsedAttr = {};
  const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(attrString)) !== null) {
    const name = match[1].toLowerCase();
    const value = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? '');
    if (name === 'href') {
      result.href = value;
    } else if (name === 'style') {
      result.style = value;
    }
  }
  return result;
}

function getInlineStyleWrappers(styleText?: string): string[] {
  if (!styleText) return [];
  const tags: string[] = [];
  const lower = styleText.toLowerCase();
  if (/font-weight\s*:\s*(bold|bolder|[6-9]00)/.test(lower)) {
    tags.push('strong');
  }
  if (/font-style\s*:\s*italic/.test(lower)) {
    tags.push('em');
  }
  if (/text-decoration(?:-line)?\s*:[^;]*underline/.test(lower)) {
    tags.push('u');
  }
  return tags;
}

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);
const BLOCK_TAGS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre']);
const LIST_TAGS = new Set(['ul', 'ol']);
const DROP_CONTENT_TAGS = new Set(['script', 'style', 'head', 'title', 'iframe', 'object', 'embed', 'svg']);

type StackEntry = {
  tag: string;
  extraCloseTags?: string[];
  suppressClose?: boolean;
};

/**
 * Sanitizes and normalizes HTML from rich text editors or external clipboard pastes into
 * clean, email-safe semantic HTML preserving paragraphs, line breaks, lists, inline styles,
 * and clickable hyperlinks with their original anchor text and href.
 */
export function sanitizeEmailHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) {
    return '';
  }

  // Remove HTML comments
  const cleanedInput = rawHtml.replace(/<!--[\s\S]*?-->/g, '');

  const tokenRegex = /<\/?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  const output: string[] = [];
  const stack: StackEntry[] = [];
  let skipDepth = 0;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(cleanedInput)) !== null) {
    const [fullToken, rawTagName, rawAttrs = '', textContent] = match;

    if (textContent !== undefined) {
      if (skipDepth > 0) continue;
      // Preserve single spaces; normalize carriage returns
      const normalizedText = textContent.replace(/\r\n?/g, '\n');
      output.push(normalizedText);
      continue;
    }

    const tagName = rawTagName.toLowerCase();
    const isClosing = fullToken.startsWith('</');
    const isSelfClosing = fullToken.endsWith('/>') || VOID_TAGS.has(tagName);

    if (DROP_CONTENT_TAGS.has(tagName)) {
      if (!isSelfClosing) {
        if (isClosing) {
          skipDepth = Math.max(0, skipDepth - 1);
        } else {
          skipDepth += 1;
        }
      }
      continue;
    }

    if (skipDepth > 0) {
      continue;
    }

    if (tagName === 'br') {
      output.push('<br>');
      continue;
    }

    if (isClosing) {
      // Pop matching tag from stack
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        const entry = stack[i];
        const matchesTag =
          entry.tag === tagName ||
          (tagName === 'b' && entry.tag === 'strong') ||
          (tagName === 'i' && entry.tag === 'em') ||
          (BLOCK_TAGS.has(tagName) && entry.tag === 'p');

        if (matchesTag) {
          const popped = stack.splice(i, 1)[0];
          if (popped.extraCloseTags) {
            for (let j = popped.extraCloseTags.length - 1; j >= 0; j -= 1) {
              output.push(`</${popped.extraCloseTags[j]}>`);
            }
          }
          if (!popped.suppressClose) {
            output.push(`</${popped.tag}>`);
          }
          break;
        }
      }
      continue;
    }

    if (isSelfClosing) {
      continue;
    }

    // Opening tag mapping
    if (tagName === 'a') {
      const attrs = parseAttributes(rawAttrs);
      const validHref = attrs.href ? normalizeUrl(attrs.href) : null;
      if (validHref) {
        output.push(`<a href="${escapeHtml(validHref)}">`);
        stack.push({ tag: 'a' });
      } else {
        // Invalid or empty link: unwrap so anchor text is preserved without broken <a>
        stack.push({ tag: 'a', suppressClose: true });
      }
      continue;
    }

    if (tagName === 'b' || tagName === 'strong') {
      output.push('<strong>');
      stack.push({ tag: 'strong' });
      continue;
    }

    if (tagName === 'i' || tagName === 'em') {
      output.push('<em>');
      stack.push({ tag: 'em' });
      continue;
    }

    if (tagName === 'u') {
      output.push('<u>');
      stack.push({ tag: 'u' });
      continue;
    }

    if (LIST_TAGS.has(tagName) || tagName === 'li') {
      output.push(`<${tagName}>`);
      stack.push({ tag: tagName });
      continue;
    }

    if (BLOCK_TAGS.has(tagName)) {
      const isHeading = /^h[1-6]$/.test(tagName);
      const mapped = tagName === 'blockquote' ? 'blockquote' : 'p';
      output.push(`<${mapped}>`);
      if (isHeading) {
        output.push('<strong>');
        stack.push({ tag: mapped, extraCloseTags: ['strong'] });
      } else {
        stack.push({ tag: mapped });
      }
      continue;
    }

    if (tagName === 'span') {
      const attrs = parseAttributes(rawAttrs);
      const wrappers = getInlineStyleWrappers(attrs.style);
      if (wrappers.length > 0) {
        for (const w of wrappers) {
          output.push(`<${w}>`);
        }
        stack.push({ tag: 'span', suppressClose: true, extraCloseTags: wrappers });
      } else {
        stack.push({ tag: 'span', suppressClose: true });
      }
      continue;
    }

    // Any other wrapper tag (e.g. font, section, article) -> unwrap cleanly
    stack.push({ tag: tagName, suppressClose: true });
  }

  // Close any unclosed tags cleanly
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    const entry = stack[i];
    if (entry.extraCloseTags) {
      for (let j = entry.extraCloseTags.length - 1; j >= 0; j -= 1) {
        output.push(`</${entry.extraCloseTags[j]}>`);
      }
    }
    if (!entry.suppressClose) {
      output.push(`</${entry.tag}>`);
    }
  }

  let html = output.join('');

  // Clean up empty formatting tags created by editors
  html = html
    .replace(/<(strong|em|u)>\s*<\/\1>/gi, '')
    .replace(/<p>\s*<\/p>/gi, '')
    .replace(/(<br>\s*)+<\/p>/gi, (m, _g, offset, full) => {
      // Preserve intentional blank paragraph <p><br></p>, strip trailing <br> after text
      const before = full.slice(Math.max(0, offset - 3), offset);
      return before === '<p>' ? '<br></p>' : '</p>';
    });

  // Ensure top-level bare text/inline nodes are wrapped in <p>...</p>
  const normalized = wrapOrphanTopLevelInline(html).trim();

  // If there is no visible text content and no list/link content, return empty string
  if (!hasMeaningfulContent(normalized)) {
    return '';
  }

  return normalized;
}

function wrapOrphanTopLevelInline(html: string): string {
  // Split at top-level block tags while keeping block tags intact
  const blockPattern = /(<(?:p|ul|ol|blockquote)(?:\s[^>]*)?>[\s\S]*?<\/(?:p|ul|ol|blockquote)>)/gi;
  const parts = html.split(blockPattern);
  const rebuilt: string[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (/^<(?:p|ul|ol|blockquote)(?:\s|>)/i.test(part)) {
      // Flatten nested <p> inside <p> if contentEditable created one
      const fixedNestedP = part.replace(/^<p>([\s\S]*)<\/p>$/i, (_, inner: string) => {
        if (/<p>/i.test(inner)) {
          return inner
            .replace(/<\/p>\s*<p>/gi, '</p><p>')
            .replace(/^([^<]+)/, '<p>$1</p>')
            .replace(/<p>\s*<\/p>/gi, '');
        }
        return `<p>${inner}</p>`;
      });
      rebuilt.push(fixedNestedP);
    } else {
      const trimmed = part.trim();
      if (!trimmed) continue;
      // Split plain newlines into paragraphs
      const lines = trimmed
        .split(/\n{2,}/)
        .map((chunk) => chunk.replace(/\n/g, '<br>').trim())
        .filter(Boolean);
      for (const line of lines) {
        rebuilt.push(`<p>${line}</p>`);
      }
    }
  }

  return rebuilt.join('\n');
}

export function hasMeaningfulContent(html: string): boolean {
  if (!html) return false;
  const stripped = html
    .replace(/<br\s*\/?>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return stripped.length > 0;
}

/**
 * Converts plain text (e.g., pasted from a non-HTML source) into safe HTML paragraphs,
 * auto-linking bare http(s) URLs.
 */
export function plainTextToEmailHtml(plainText: string): string {
  const normalized = plainText.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return '';

  const paragraphs = normalized.split(/\n{2,}/);
  return paragraphs
    .map((para) => {
      const lines = para.split('\n').map((line) => {
        const escaped = escapeHtml(line);
        return escaped.replace(
          /(https?:\/\/[^\s<>"']+)/gi,
          (url) => `<a href="${url}">${url}</a>`
        );
      });
      return `<p>${lines.join('<br>')}</p>`;
    })
    .join('\n');
}

/**
 * Extracts all hyperlinks with their destination URL and visible anchor text.
 */
export function extractLinksFromHtml(html: string): EmailLink[] {
  if (!html) return [];
  const links: EmailLink[] = [];
  const anchorRegex = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null) {
    const href = decodeHtmlEntities(match[1] ?? match[2] ?? '').trim();
    const rawInner = match[3] ?? '';
    const text = decodeHtmlEntities(rawInner.replace(/<[^>]+>/g, '')).trim();
    if (href) {
      links.push({ href, text: text || href });
    }
  }
  return links;
}

/**
 * Generates a readable plain-text snippet ONLY for compact list previews and search.
 * Never used for email transmission or template storage.
 */
export function htmlToPlainTextPreview(html: string): string {
  if (!html) return '';
  const withBreaks = html
    .replace(/<\/(p|li|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(withBreaks)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Wraps clean body HTML in an email-client-safe HTML document for Gmail API and Microsoft Graph API,
 * preserving every paragraph, list, inline style, and <a href="..."> hyperlink untouched.
 */
export function wrapHtmlForEmail(bodyHtml: string): string {
  const sanitized = sanitizeEmailHtml(bodyHtml);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 15px;
      line-height: 1.6;
      color: #1f2937;
      margin: 0;
      padding: 0;
    }
    p { margin: 0 0 12px 0; }
    p:last-child { margin-bottom: 0; }
    ul, ol { margin: 0 0 12px 0; padding-left: 22px; }
    li { margin: 4px 0; }
    a { color: #1a73e8; text-decoration: underline; }
    blockquote {
      margin: 0 0 12px 0;
      padding-left: 12px;
      border-left: 3px solid #cbd5e1;
      color: #475569;
    }
  </style>
</head>
<body>
${sanitized}
</body>
</html>`;
}

/**
 * Builds the HTML document rendered inside the in-app WebView Preview screen.
 */
export function buildPreviewDocumentHtml(bodyHtml: string, isDark: boolean): string {
  const sanitized = sanitizeEmailHtml(bodyHtml);
  const textColor = isDark ? '#F1F5F9' : '#0F172A';
  const mutedColor = isDark ? '#94A3B8' : '#475569';
  const linkColor = isDark ? '#60A5FA' : '#1A73E8';
  const bgColor = isDark ? '#131C2B' : '#FFFFFF';
  const quoteBorder = isDark ? '#334155' : '#CBD5E1';

  const content =
    sanitized || `<p style="color:${mutedColor};font-style:italic;">No email content</p>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background-color: ${bgColor};
      color: ${textColor};
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      font-size: 15.5px;
      line-height: 1.62;
      word-wrap: break-word;
      overflow-wrap: anywhere;
    }
    .mailflow-preview {
      padding: 16px;
    }
    p { margin: 0 0 12px 0; }
    p:last-child { margin-bottom: 0; }
    ul, ol { margin: 0 0 12px 0; padding-left: 22px; }
    li { margin: 4px 0; }
    a {
      color: ${linkColor};
      text-decoration: underline;
      font-weight: 500;
    }
    blockquote {
      margin: 0 0 12px 0;
      padding-left: 12px;
      border-left: 3px solid ${quoteBorder};
      color: ${mutedColor};
    }
  </style>
</head>
<body>
  <div class="mailflow-preview">${content}</div>
  <script>
    function reportHeight() {
      var h = document.documentElement.scrollHeight || document.body.scrollHeight;
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'height', height: h }));
      }
    }
    window.addEventListener('load', reportHeight);
    setTimeout(reportHeight, 120);
  </script>
</body>
</html>`;
}
