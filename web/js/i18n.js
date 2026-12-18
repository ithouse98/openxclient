// Multi-language (i18n) support for OpenXClient.
// Zero-dependency: each locale is an ES module under web/js/locales/<code>.js exporting
// { strings: { [english]: translated }, patterns?: Array<[RegExp, string | Function]> }.
//
//   LANGUAGES             available languages: { code, name, native, dir }
//   lang()                current language code ("en", "fa", ...)
//   langInfo(code?)       metadata for a language code
//   isRtl()               whether the current language is right-to-left
//   setLang(code, opts?)  switches language, updates <html lang dir>, persists in localStorage
//   onLang(fn)            subscribes to language changes; returns unsubscribe function
//   t(text, vars?)        translates a string and substitutes {name} placeholders
//   tr(text)              translates a UI string when a non-English locale is active
import fa from './locales/fa.js';

export const LANG_KEY = 'oxc.lang';

export const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', dir: 'ltr' },
  { code: 'fa', name: 'Persian', native: 'فارسی', dir: 'rtl' },
];

const LOCALES = {
  fa,
};

const BY_CODE = new Map(LANGUAGES.map((l) => [l.code, l]));

function readStoredLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && BY_CODE.has(saved)) return saved;
  } catch { /* storage unavailable */ }
  return 'en';
}

let current = readStoredLang();

export const lang = () => current;
export const langInfo = (code = current) => BY_CODE.get(code) || LANGUAGES[0];
export const isRtl = () => langInfo(current).dir === 'rtl';

function applyDocumentLang(code) {
  const info = langInfo(code);
  try {
    document.documentElement.lang = info.code;
    document.documentElement.dir = info.dir;
    document.documentElement.dataset.lang = info.code;
  } catch { /* non-browser environment */ }
}

applyDocumentLang(current);

const listeners = new Set();
export function onLang(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Switches the active UI language, persists it to localStorage, updates <html lang dir>,
 * and reloads the page by default so all mounted views and web components re-render cleanly.
 */
export function setLang(code, { reload = true } = {}) {
  if (!BY_CODE.has(code) || code === current) return;
  current = code;
  try { localStorage.setItem(LANG_KEY, code); } catch { /* storage unavailable */ }
  applyDocumentLang(code);
  for (const fn of listeners) {
    try { fn(code); } catch { /* ignore listener errors */ }
  }
  if (reload && typeof window !== 'undefined' && window.location) {
    window.location.reload();
  }
}

function interpolate(str, vars) {
  if (!vars) return str;
  return str.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/**
 * Translates a UI string when a non-English locale is active.
 * Looks up exact match first, then trimmed match (preserving leading/trailing whitespace),
 * then locale regex patterns for dynamic phrases. Falls back to the original string.
 */
export function tr(text) {
  if (current === 'en' || typeof text !== 'string' || !text) return text;
  const locale = LOCALES[current];
  if (!locale) return text;

  const dict = locale.strings;
  if (dict) {
    if (Object.prototype.hasOwnProperty.call(dict, text)) return dict[text];
    const trimmed = text.trim();
    if (trimmed && trimmed !== text && Object.prototype.hasOwnProperty.call(dict, trimmed)) {
      const lead = text.slice(0, text.indexOf(trimmed));
      const trail = text.slice(text.indexOf(trimmed) + trimmed.length);
      return lead + dict[trimmed] + trail;
    }
  }

  if (locale.patterns) {
    for (const [re, rep] of locale.patterns) {
      if (re.test(text)) return text.replace(re, rep);
    }
  }

  return text;
}

/** Translates `text` and substitutes `{key}` placeholders from `vars`. */
export function t(text, vars) {
  return interpolate(tr(text), vars);
}
