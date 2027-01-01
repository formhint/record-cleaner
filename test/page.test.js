// What is written in two places: the texts, and the API's address.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { API, DAILY_LIMIT } from "../js/config.js";
import cs from "../js/locales/cs.js";
import en from "../js/locales/en.js";
import sk from "../js/locales/sk.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
/** @type {[string, Record<string, import("../js/locales/en.js").Message>][]} */
const LOCALES = [["en", en], ["sk", sk], ["cs", cs]]; // prettier-ignore

test("the page's policy lets it talk to the API and to nobody else", () => {
  const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";
  assert.match(policy, /^default-src 'none';/);
  assert.match(policy, new RegExp(`connect-src ${API};`));
  assert.doesNotMatch(policy, /unsafe|\*/);
  assert.doesNotMatch(html, /\sstyle="|\son\w+="|<script(?![^>]*src=)/);
});

test("index.html holds the English texts", () => {
  const values = /** @type {Record<string, number>} */ ({ limit: DAILY_LIMIT, records: DAILY_LIMIT / 4 });
  const found = [...html.matchAll(/data-t="([^"]+)"[^>]*>([^<]*)</g)];
  assert.ok(found.length > 20);
  for (const [, key = "", text] of found) {
    const message = /** @type {Record<string, unknown>} */ (en)[key];
    assert.equal(typeof message, "string", key);
    assert.equal(text, String(message).replace(/\{(\w+)\}/g, (_, name) => (values[name] ?? NaN).toLocaleString("en")), key);
  }
  assert.ok(html.includes(`<title>${en["page.title"]}</title>`));
});

test("every language has every text, with the same values in it and a form for every number", () => {
  const holes = (/** @type {string} */ text) => [...new Set(text.match(/\{\w+\}/g))].sort().join();
  for (const [language, texts] of LOCALES) {
    assert.deepEqual(Object.keys(texts), Object.keys(en), language);
    const forms = new Intl.PluralRules(language);
    for (const [key, message] of Object.entries(texts)) {
      const english = /** @type {Record<string, import("../js/locales/en.js").Message>} */ (en)[key];
      const expected = holes(typeof english === "string" ? english : (english?.other ?? ""));
      assert.equal(typeof message, typeof english, `${language} ${key}`);
      for (const text of typeof message === "string" ? [message] : Object.values(message)) {
        assert.equal(holes(text), expected, `${language} ${key}`);
        assert.doesNotMatch(text, /[\u2013\u2014]/, `${language} ${key}`);
      }
      if (typeof message === "string") continue;
      for (let n = 0; n < 120; n += 1) assert.ok(message[forms.select(n)] ?? message.other, `${language} ${key} ${n}`);
    }
  }
});
