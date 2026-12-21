import { labels, aliases } from './labels';
import { home } from './home';
import { info } from './info';
import { errors } from './errors';
import { voter } from './voter';
import { admin } from './admin';
import { ballot } from './ballot';
import type { Language, Messages, Values } from './types';

export const messages: Messages = { ...labels, ...home, ...info, ...errors, ...voter, ...admin, ...ballot };
const columns = { hi: 0, kn: 1, ta: 2, te: 3, ml: 4 } as const;

export function translator(lang: Language) {
  return (key: string, values?: Values): string => {
    const english = Object.prototype.hasOwnProperty.call(aliases, key) ? aliases[key] : key;
    const row = Object.prototype.hasOwnProperty.call(messages, english) ? messages[english] : undefined;
    const text = lang === 'en' ? english : row?.[columns[lang]] ?? english;
    if (!values) return text;
    return text.replace(/\{(\w+)\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match
    );
  };
}
