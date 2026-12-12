import catalogue from './te.json';
import overrides from './te-overrides.json';
import type { UiLanguage } from './store';
import { teluguMoneyWords } from './money-words';

const translations: Record<string, string> = { ...catalogue, ...overrides };
const telugu = /[\u0C00-\u0C7F]/u;
const reverse = new Map<string, string>();
for (const [english, translated] of Object.entries(translations)) {
  if (!reverse.has(translated)) reverse.set(translated, english);
}

/** Only presentation text is translated. Field values and document bindings never pass here. */
export function englishUiText(text: string): string {
  if (!telugu.test(text)) return text;
  if (reverse.has(text)) return reverse.get(text)!;
  // Historical dropdown values contain English plus a Telugu explanation.
  // Keep the canonical value intact and select just one displayed caption.
  if (/[A-Za-z]/.test(text)) {
    const caption = text.replace(/\s*\([^)]*[\u0C00-\u0C7F][^)]*\)/gu, '').trim();
    if (caption !== text && translations[caption]) return caption;
  }
  return text;
}

const templates = Object.entries(translations).filter(([key]) => {
  const count = (key.match(/\{\{\d+\}\}/g) || []).length;
  const literals = key.replace(/\{\{\d+\}\}/g, '');
  // Short, separated UI counters are safe to match. Never turn arbitrary
  // generated prose or adjacent substitutions into backtracking expressions.
  return count > 0 && count <= 4 && !/\}\}\s*\{\{/.test(key) && (literals.match(/[A-Za-z]/g) || []).length >= 5 && (!key.startsWith('{{') || count <= 2);
}).sort(([a],[b]) => b.replace(/\{\{\d+\}\}/g,'').length - a.replace(/\{\{\d+\}\}/g,'').length).map(([key, value]) => ({
  parts: key.split(/\{\{\d+\}\}/), value,
}));

function matchTemplate(text: string, parts: string[]): string[] | null {
  if (!text.startsWith(parts[0])) return null;
  const captures: string[] = [];
  let cursor = parts[0].length;
  for (let index = 1; index < parts.length; index++) {
    const separator = parts[index];
    const end = separator ? text.indexOf(separator, cursor) : text.length;
    if (end < cursor) return null;
    captures.push(text.slice(cursor, end));
    cursor = end + separator.length;
  }
  return cursor === text.length ? captures : null;
}

export function uiText(value: string, language: UiLanguage): string {
  if (!value.trim()) return value;
  const leading = value.match(/^\s*/)?.[0] || '';
  const trailing = value.match(/\s*$/)?.[0] || '';
  const original = englishUiText(value.trim());
  const text = original.replace(/\s+/g, ' ');
  if (language === 'en') return leading + original + trailing;
  const amountWords = teluguMoneyWords(text);
  if (amountWords) return leading + amountWords + trailing;
  const direct = translations[text];
  if (direct) return leading + direct + trailing;
  for (const template of templates) {
    const match = matchTemplate(text, template.parts);
    if (match) return leading + template.value.replace(/\{\{(\d+)\}\}/g, (_, index) => {
      const part = match[Number(index)];
      return translations[part] || part;
    }) + trailing;
  }
  // Split counters, required markers and composite accessible labels without
  // changing unknown text (names, uploaded filenames or source quotations).
  const suffix = text.match(/^(.*?)(\s+\*|\s*\(optional\)|\s*\(required\)|\s+\d+(?:\s*\/\s*\d+)?)$/i);
  if (suffix && translations[suffix[1]]) return leading + translations[suffix[1]] + uiText(suffix[2], language) + trailing;
  return leading + original.split(/(\s+[—·]\s+|\n)/).map(part => translations[part] || part).join('') + trailing;
}
