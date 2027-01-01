// The second screen: what each column holds, for which country, and with whose key.

import { FIELDS } from "./columns.js";
import { DAILY_LIMIT } from "./config.js";
import { countryList } from "./countries.js";
import { ENCODINGS } from "./csv.js";
import { fill, h } from "./dom.js";
import { language, site, t } from "./i18n.js";
import { estimate } from "./records.js";

/** @typedef {import("./table.js").Table} Table */
/** @typedef {import("./table.js").ReadOptions} ReadOptions */
/** @typedef {import("./records.js").Plan} Plan */

const PREVIEW_ROWS = 5;
const LISTED = 5;
const DELIMITERS = /** @type {const} */ ([[",", "comma"], [";", "semicolon"], ["\t", "tab"], ["|", "pipe"]]); // prettier-ignore

/** A, B, …, Z, AA: a column without a name, as a spreadsheet calls it. @param {number} at @returns {string} */
const letters = (at) => (at >= 26 ? letters(Math.floor(at / 26) - 1) : "") + String.fromCharCode(65 + (at % 26));

/** @param {Table} table @param {number} column */
export function columnName(table, column) {
  const name = table.head < 0 ? "" : (table.rows[table.head]?.[column] ?? "").trim();
  return name || t("columns.unnamed", { name: letters(column) });
}

/** What keeps a key from being one: nothing typed, or something else. @param {string} key */
export function keyProblem(key) {
  if (!key) return t("start2.nokey");
  return /^pk_[\w-]+$/.test(key) ? "" : t("start2.badkey");
}

/**
 * The key's field, here and where a run goes on. Its value lives in the page's memory alone.
 * @param {string} key
 * @param {(key: string) => void} onKey
 */
export function keyField(key, onKey) {
  const error = h("p", { className: "hint", role: "alert" });
  const input = h("input", {
    id: "key", className: "input", type: "password", autocomplete: "off", spellcheck: false, value: key, placeholder: "pk_…",
    "aria-describedby": "key-hint",
    oninput: () => {
      input.removeAttribute("aria-invalid");
      error.textContent = "";
      onKey(input.value.trim());
    },
  }); // prettier-ignore
  const field = h(
    "div",
    { className: "field key" },
    h("label", { for: "key" }, t("start2.key")),
    input,
    h("p", { id: "key-hint", className: "hint" }, t("start2.key.hint"), " ", h("a", { href: site("/register/") }, t("start2.key.get"))),
    error,
  );
  /** Says what is wrong, or that nothing is. */
  const check = () => {
    const problem = keyProblem(input.value.trim());
    error.textContent = problem;
    if (problem) {
      input.setAttribute("aria-invalid", "true");
      input.focus();
    }
    return !problem;
  };
  return { field, check };
}

/**
 * @param {HTMLElement} root
 * @param {{ table: Table, plan: Plan, key: string, sample: boolean, replaces: string }} state replaces: the name of
 *   an unfinished file, which a start takes the place of
 * @param {{ onRead: (options: ReadOptions) => void, onPlan: (plan: Plan) => void, onKey: (key: string) => void,
 *   onStart: () => void, onOther: () => void }} on
 */
export function showColumns(root, { table, plan, key, sample, replaces }, on) {
  const { mapping } = plan;
  const first = table.head + 1;
  const rows = table.rows.map((cells, at) => ({ cells, at })).slice(first).filter(({ cells }) => cells.some((cell) => cell.trim()));
  const columns = Array.from({ length: table.width }, (_, column) => column);
  const fieldOf = (/** @type {number} */ column) => FIELDS.find((field) => mapping[field] === column);

  const pick = (/** @type {number} */ column, /** @type {string} */ field) => {
    const next = { ...mapping };
    const before = fieldOf(column);
    if (before) delete next[before];
    // A field has one column: taking it here frees it there.
    if (field) next[/** @type {import("./columns.js").Field} */ (field)] = column;
    on.onPlan({ ...plan, mapping: next });
    root.querySelector(/** @type {"select"} */ (`#column-${column}`))?.focus();
  };

  const preview = h(
    "div",
    { className: "sheet", tabIndex: 0, role: "region", "aria-label": t("columns.title") },
    h(
      "table",
      {},
      h(
        "thead",
        {},
        h("tr", {}, h("td", {}), columns.map((column) =>
          h("td", { className: fieldOf(column) ? "picked" : "" },
            h("select", {
              id: `column-${column}`,
              "aria-label": t("columns.select", { name: columnName(table, column) }),
              onchange: (/** @type {Event} */ event) => pick(column, /** @type {HTMLSelectElement} */ (event.target).value),
            },
              h("option", { value: "" }, t("columns.skip")),
              FIELDS.map((field) => h("option", { value: field, selected: fieldOf(column) === field }, t(`field.${field}`))),
            )),
        )),
        h("tr", {}, h("th", { scope: "col", className: "row-number" }, t("columns.row")), columns.map((column) =>
          h("th", { scope: "col", className: fieldOf(column) ? "picked" : "" }, columnName(table, column)))),
      ),
      h("tbody", {}, rows.slice(0, PREVIEW_ROWS).map(({ cells, at }) =>
        h("tr", {}, h("td", { className: "row-number" }, String(at + 1)), columns.map((column) => h("td", {}, cells[column] ?? ""))))),
    ),
  ); // prettier-ignore

  const choice = (/** @type {string} */ label, /** @type {HTMLSelectElement} */ select) => h("label", {}, label, select);
  const chosen = (/** @type {Event} */ event) => /** @type {HTMLSelectElement} */ (event.target).value;
  const reading = h(
    "div",
    { className: "reading" },
    h(
      "label",
      { className: "check" },
      h("input", {
        type: "checkbox",
        checked: table.head >= 0,
        onchange: (/** @type {Event} */ event) => on.onRead({ header: /** @type {HTMLInputElement} */ (event.target).checked }),
      }),
      t("columns.header"),
    ),
    table.style && choice(t("columns.delimiter"), h("select", { onchange: (/** @type {Event} */ event) => on.onRead({ delimiter: chosen(event) }) },
      DELIMITERS.map(([sign, name]) => h("option", { value: sign, selected: sign === table.style?.delimiter }, t(`columns.delimiter.${name}`))))),
    table.style && choice(t("columns.encoding"), h("select", { onchange: (/** @type {Event} */ event) => on.onRead({ encoding: chosen(event) }) },
      ENCODINGS.map((encoding) => h("option", { value: encoding, selected: encoding === table.style?.encoding }, encoding.toUpperCase().replace("WINDOWS", "Windows"))))),
    table.sheets && table.sheets.length > 1 && choice(t("columns.sheet"), h("select", { onchange: (/** @type {Event} */ event) => on.onRead({ sheet: chosen(event) }) },
      table.sheets.map((sheet) => h("option", { value: sheet, selected: sheet === table.sheet }, sheet)))),
  ); // prettier-ignore

  const { field, check } = keyField(key, on.onKey);
  const found = estimate(table, plan);
  const ready = found.records > 0;
  const start = () => {
    if (sample || check()) on.onStart();
  };

  fill(root,
    h("div", { className: "section-head" },
      h("div", {},
        h("h1", {}, t("columns.title")),
        h("p", {}, t("columns.lead")),
        h("p", { className: "file-name" }, table.name)),
      h("button", { type: "button", className: "btn", onclick: on.onOther }, t("columns.other"))),
    reading,
    preview,
    rows.length > PREVIEW_ROWS && h("p", { className: "hint" }, t("columns.more", { n: rows.length - PREVIEW_ROWS })),
    h("form", { className: "begin", onsubmit: (/** @type {Event} */ event) => { event.preventDefault(); start(); } },
      h("div", { className: "total", role: "status" }, totals(found, plan)),
      h("div", { className: "field" },
        h("label", { for: "country" }, t(mapping.cc === undefined ? "start2.country" : "start2.country.empty")),
        h("select", { id: "country", "aria-describedby": "country-hint",
          onchange: (/** @type {Event} */ event) => {
            on.onPlan({ ...plan, country: chosen(event) });
            root.querySelector(/** @type {"select"} */ ("#country"))?.focus();
          } },
          h("option", { value: "" }, t("start2.country.none")),
          countryList(language).map(({ code, name }) => h("option", { value: code, selected: code === plan.country }, name))),
        h("p", { id: "country-hint", className: "hint" }, t("start2.country.hint"))),
      sample ? h("p", {}, t("start2.sample.note")) : field,
      !sample && replaces && h("p", { className: "notice notice-warn" }, t("start2.replaces", { name: replaces })),
      h("div", { className: "actions" },
        h("button", { type: "submit", className: "btn btn-primary btn-large", disabled: !ready }, t(sample ? "start2.sample" : "start2.button")))),
  ); // prettier-ignore
}

/** @param {ReturnType<typeof estimate>} found @param {Plan} plan */
function totals(found, { mapping }) {
  if (!found.records) return [h("p", { className: "notice notice-warn" }, t("start2.nofields"))];
  const days = Math.ceil(found.requests / DAILY_LIMIT);
  const display = new Intl.DisplayNames([language], { type: "region" });
  const country = (/** @type {[string, number]} */ [code, n]) => `${display.of(code.toUpperCase())} (${n.toLocaleString(language)})`;
  const some = (/** @type {string[]} */ list) => list.slice(0, LISTED).join(", ") + (list.length > LISTED ? ", …" : "");
  const unread = found.unread.reduce((sum, [, n]) => sum + n, 0);
  const missing = found.withoutCountry;
  const address = mapping.street !== undefined || mapping.postcode !== undefined || mapping.number !== undefined;
  const warning = (/** @type {string} */ text) => h("p", { className: "notice notice-warn" }, text);
  return [
    h("p", {}, h("strong", {}, t("start2.total", {
      records: t("start2.records", { n: found.records }),
      requests: t("start2.requests", { n: found.requests }),
    })), " ", days > 1 ? t("start2.days", { n: days, limit: DAILY_LIMIT }) : t("start2.fits", { limit: DAILY_LIMIT })),
    mapping.cc !== undefined && found.countries.length > 0 && h("p", {}, t("start2.countries", { list: some(found.countries.map(country)) })),
    address && mapping.city === undefined && warning(t("start2.nocity")),
    unread > 0 && warning(t("start2.unread", { n: unread, list: some(found.unread.map(([cell]) => cell)) })),
    missing > 0 && warning(t("start2.nocountry", { n: missing })),
  ]; // prettier-ignore
}
