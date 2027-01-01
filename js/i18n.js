// The page's language: the one chosen before, else the browser's, else English.

import { SITE } from "./config.js";
import cs from "./locales/cs.js";
import en from "./locales/en.js";
import sk from "./locales/sk.js";

/** @typedef {keyof typeof en} Key */
/** @typedef {import("./locales/en.js").Message} Message */

/** @type {Record<string, Record<Key, Message>>} */
const LOCALES = { en, sk, cs };
const KEPT = "formhint-record-cleaner-language";

export let language = "en";

function kept() {
  try {
    return localStorage.getItem(KEPT);
  } catch {
    return null;
  }
}

/** @param {string} [chosen] */
export function setLanguage(chosen) {
  if (chosen) {
    try {
      localStorage.setItem(KEPT, chosen);
    } catch {
      // Not kept; this visit has it all the same.
    }
  }
  const asked = new URLSearchParams(location.search).get("lang");
  const wanted = [chosen, asked, kept(), ...navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase())];
  language = wanted.find((code) => code && Object.hasOwn(LOCALES, code)) ?? "en";
  document.documentElement.lang = language;
}

/** @param {number} value */
export const number = (value) => new Intl.NumberFormat(language).format(value);

/**
 * Numbers among the values are written the language's way; `n` chooses the plural form.
 * @param {Key} key
 * @param {Record<string, string | number>} [values]
 */
export function t(key, values = {}) {
  /** @type {Message} */
  const message = LOCALES[language]?.[key] ?? en[key] ?? "";
  const text =
    typeof message === "string"
      ? message
      : (message[new Intl.PluralRules(language).select(Number(values.n))] ?? message.other ?? "");
  return text.replace(/\{(\w+)\}/g, (/** @type {string} */ _, /** @type {string} */ name) => {
    const value = values[name];
    return typeof value === "number" ? number(value) : (value ?? "");
  });
}

/** A page of formhint.com in this language. @param {string} path */
export const site = (path) => `${SITE}${language === "en" ? "" : `/${language}`}${path}`;
