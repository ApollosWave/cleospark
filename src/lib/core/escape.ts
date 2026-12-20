const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;'
};

const HEX_RE = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const VAR_RE = /^var\(\s*--[a-z_][\w-]*(?:\s*,\s*#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8}))?\s*\)$/i;
const FUNC_RE = /^(?:rgba?|hsla?|oklch)\(\s*[\d.+\s,/%-]+(?:(?:deg|rad|grad|turn|none)[\d.+\s,/%-]*)*\)$/i;

let cssKeywords: Set<string> | undefined;

const getKeywords = (): Set<string> =>
  (cssKeywords ??= new Set(
    (
      'aqua black blue brown coral crimson currentcolor cyan gold gray green grey inherit lime ' +
      'maroon navy olive orange red silver tan teal transparent white yellow'
    ).split(' ')
  ));

export const escapeHtml = (value: string): string => value.replace(/[&<>"'`]/g, (ch) => HTML_ESCAPES[ch]);

export const escapeAttr = escapeHtml;

export function safeColor(value: string | undefined, fallback: string): string {
  const t = value?.trim();
  return t && (HEX_RE.test(t) || VAR_RE.test(t) || FUNC_RE.test(t) || getKeywords().has(t.toLowerCase()))
    ? t
    : fallback;
}
