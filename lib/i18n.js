/**
 * Lightweight offline i18n helper (one module per language in lib/locales/).
 */

import en from './locales/en.js';
import ru from './locales/ru.js';

export const LOCALES = Object.freeze({ en, ru });

export function t(lang, key) {
  const table = LOCALES[lang] || LOCALES.en;
  return table[key] || LOCALES.en[key] || key;
}

export function isSensitiveCookieName(name) {
  return /(session|sess|token|auth|jwt|sid|csrf|xsrf|password|secret|apikey|api_key)/i.test(name || '');
}
