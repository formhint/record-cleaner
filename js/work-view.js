// The third screen: how far the run is, and the ledger of its results, where a person decides on every guess.

import { keyField } from "./columns-view.js";
import { fill, h, marked } from "./dom.js";
import { language, number, t } from "./i18n.js";
import { KINDS, bucketOf, cellsOf, itemsOf, keyOf, lineOf } from "./merge.js";

/** @typedef {import("./api.js").Answer} Answer */
/** @typedef {import("./merge.js").Bucket} Bucket */
/** @typedef {import("./merge.js").Item} Item */
/** @typedef {import("./merge.js").Kind} Kind */
/**
 * @typedef {object} Work
 * @property {import("./table.js").Table} table
 * @property {{ name: string, bytes: Uint8Array, reading: import("./table.js").ReadOptions, sample: boolean }} source
 * @property {import("./records.js").Plan} plan
 * @property {string} key
 * @property {boolean} sample
 * @property {Map<number, Answer>} answers by row
 * @property {import("./merge.js").Decisions} decisions
 * @property {number} records
 * @property {number} next the row to go on from
 * @property {AbortController | null} running
 * @property {"running" | "paused" | "done"} state
 * @property {{ until: number, usedUp: boolean } | null} wait
 * @property {import("./api.js").ApiError | null} error
 * @property {import("./api.js").Quota | null} quota
 * @property {boolean} saved whether the browser keeps the progress
 */
/**
 * @typedef {object} Actions
 * @property {(key: string) => void} onKey
 * @property {() => void} onPause
 * @property {() => void} onContinue
 * @property {(columns: boolean) => void} onDownload
 * @property {() => void} onDecide after any change of the decisions
 * @property {() => void} onNew
 * @property {() => void} onDelete
 */

const TABS = /** @type {const} */ (["confirm", "decided", "problem", "fixed", "unchecked"]);
/** @typedef {typeof TABS[number]} Tab */
const PAGE = 50;

/** What is wrong, in words. @param {string} reason @param {Kind} kind */
export function reasonText(reason, kind) {
  const group = kind === "address" || kind === "email" || kind === "phone" || kind === "iban" ? kind : "name";
  const key = `reason.${group}.${reason}`;
  const text = t(/** @type {any} */ (key));
  // One the page doesn't know yet is better shown raw than left out.
  return text || reason;
}

export class WorkView {
  /** @param {HTMLElement} root @param {Work} work @param {Actions} on */
  constructor(root, work, on) {
    this.work = work;
    this.on = on;
    /** @type {Tab} */
    this.tab = "confirm";
    /** @type {Kind | ""} */
    this.kind = "";
    this.page = 0;
    this.addColumns = true;
    /** The ones the open tab lists. They stay in it once decided on, until it is opened again. @type {Item[]} */
    this.items = [];
    /** @type {Record<Bucket, Partial<Record<Kind, number>>>} */
    this.counts = { confirm: {}, decided: {}, problem: {}, fixed: {}, unchecked: {}, ok: {} };
    /** The guesses just used in one go, to undo. @type {Item[]} */
    this.used = [];

    this.panel = h("div", { className: "card run" });
    this.tabs = h("div", { className: "tabs", role: "tablist", "aria-label": t("tab.label") });
    this.tools = h("div", { className: "tools" });
    this.list = h("div", { id: "results", role: "tabpanel", tabIndex: -1 });
    this.footer = h("div", { className: "actions end" });
    this.title = h("h1", { tabIndex: -1 });
    fill(root, h("div", { className: "section-head" }, h("div", {}, this.title, h("p", { className: "file-name" }, work.table.name))),
      this.panel, this.tabs, this.tools, this.list, this.footer); // prettier-ignore

    for (const answer of work.answers.values()) this.count(answer, 1);
    this.showFooter();
    this.progress();
    this.open("confirm");
  }

  /** @param {Item} item */
  bucket(item) {
    const { table, plan, answers, decisions } = this.work;
    const answer = /** @type {Answer} */ (answers.get(item.row));
    return bucketOf(table.rows[item.row] ?? [], answer, item.kind, plan.mapping, decisions.get(keyOf(item)));
  }

  /** @param {Answer} answer @param {1 | -1} by */
  count(answer, by) {
    for (const item of itemsOf(answer)) this.countItem(item, by);
  }

  /** @param {Item} item @param {1 | -1} by */
  countItem(item, by) {
    const counts = this.counts[this.bucket(item)];
    counts[item.kind] = (counts[item.kind] ?? 0) + by;
  }

  /** How many a tab holds under the chosen filter. @param {Bucket} bucket */
  total(bucket) {
    const counts = this.counts[bucket];
    return this.kind ? (counts[this.kind] ?? 0) : Object.values(counts).reduce((sum, n) => sum + n, 0);
  }

  /** The panel over the results: state, progress, and what can be done now. */
  progress() {
    const { work, on } = this;
    const { state, wait, error, quota, sample, records, answers } = work;
    const done = state === "done";
    this.title.textContent = t(`work.${state}`);
    const resuming = state === "paused" ? keyField(work.key, on.onKey) : null;
    // A key that is there and wasn't refused needs no field.
    const asksKey = resuming && (!work.key || error?.why === "key" || error?.why === "sites" || error?.why === "blocked");
    const waiting =
      wait &&
      (wait.usedUp
        ? t("work.wait.day", { time: new Date(wait.until).toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" }) })
        : t("work.wait.minute"));
    const open = Object.values(this.counts.confirm).reduce((sum, n) => sum + n, 0);
    fill(
      this.panel,
      h("div", { className: "run-head" },
        h("p", { className: "run-state" }, t("work.progress", { done: answers.size, records })),
        sample ? h("p", {}, t("work.sample")) : quota && h("p", {}, t("work.left", { n: quota.left }))),
      h("progress", { max: Math.max(records, 1), value: answers.size, "aria-label": t("work.progress", { done: answers.size, records }) }),
      waiting && h("p", { className: "notice notice-warn", role: "status" }, waiting),
      error && h("p", { className: "notice notice-error", role: "alert" }, t(/** @type {any} */ (`work.error.${error.why}`), { detail: error.message })),
      !work.saved && !sample && h("p", { className: "notice notice-warn" }, t("work.unsaved")),
      asksKey && resuming.field,
      h("div", { className: "actions" },
        // The batch on its way is paid for, so a pause lets it come back first.
        state === "running" && h("button", {
          type: "button", className: "btn", disabled: work.running?.signal.aborted,
          onclick: () => { on.onPause(); this.progress(); },
        }, t("work.pause")),
        state === "paused" && h("button", {
          type: "button", className: "btn btn-primary",
          onclick: () => { if (!asksKey || resuming.check()) on.onContinue(); },
        }, t("work.continue")),
        h("button", {
          type: "button", className: done ? "btn btn-primary" : "btn", disabled: !answers.size,
          onclick: () => on.onDownload(this.addColumns),
        }, t(done ? "work.download" : "work.download.now")),
        h("label", { className: "check" },
          h("input", { type: "checkbox", checked: this.addColumns, onchange: (/** @type {Event} */ event) => {
            this.addColumns = /** @type {HTMLInputElement} */ (event.target).checked;
          } }),
          t("work.columns"))),
      done && open > 0 && h("p", { className: "hint" }, t("work.download.confirm", { n: open })),
    ); // prettier-ignore
  }

  /** The answers of a batch: into the counts, and at the end of the open list. @param {Answer[]} batch */
  add(batch) {
    const shown = (this.page + 1) * PAGE;
    const before = this.items.length;
    for (const answer of batch) {
      this.count(answer, 1);
      this.items.push(...this.matching(itemsOf(answer)));
    }
    this.progress();
    this.showTabs();
    this.showTools();
    // What somebody is reading stays put; only an unfilled page grows.
    if (before < shown && this.items.length > before) this.showList();
  }

  /** @param {Item[]} items */
  matching(items) {
    return items.filter((item) => (!this.kind || item.kind === this.kind) && this.bucket(item) === this.tab);
  }

  /** @param {Tab} tab */
  open(tab) {
    this.tab = tab;
    this.page = 0;
    const rows = [...this.work.answers.keys()].sort((a, b) => a - b);
    this.items = rows.flatMap((row) => this.matching(itemsOf(/** @type {Answer} */ (this.work.answers.get(row)))));
    this.showTabs();
    this.showTools();
    this.showList();
  }

  showTabs() {
    const focused = this.tabs.contains(document.activeElement);
    const step = (/** @type {KeyboardEvent} */ event) => {
      const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!by) return;
      event.preventDefault();
      this.used = [];
      this.open(/** @type {Tab} */ (TABS[(TABS.indexOf(this.tab) + by + TABS.length) % TABS.length]));
    };
    fill(this.tabs, TABS.map((tab) =>
      h("button", {
        type: "button", role: "tab", "aria-selected": tab === this.tab, "aria-controls": "results", tabIndex: tab === this.tab ? 0 : -1,
        onclick: () => { this.used = []; this.open(tab); },
        onkeydown: step,
      }, t(`tab.${tab}`), h("span", { className: "count" }, number(this.total(tab)))))); // prettier-ignore
    if (focused) /** @type {HTMLElement | null} */ (this.tabs.querySelector('[aria-selected="true"]'))?.focus();
  }

  showTools() {
    const pages = Math.max(1, Math.ceil(this.items.length / PAGE));
    const from = this.page * PAGE;
    const kinds = KINDS.filter((kind) => Object.values(this.counts).some((counts) => counts[kind]));
    const open = this.tab === "confirm" ? this.total("confirm") : 0;
    const turn = (/** @type {number} */ by) => {
      this.page += by;
      this.showTools();
      this.showList();
      this.list.focus({ preventScroll: true });
      this.tabs.scrollIntoView();
    };
    fill(this.tools,
      h("label", {}, t("filter.kind"),
        h("select", { onchange: (/** @type {Event} */ event) => {
          this.kind = /** @type {Kind | ""} */ (/** @type {HTMLSelectElement} */ (event.target).value);
          this.used = [];
          this.open(this.tab);
          this.tools.querySelector("select")?.focus();
        } },
          h("option", { value: "" }, t("filter.all")),
          kinds.map((kind) => h("option", { value: kind, selected: kind === this.kind }, t(`field.${kind}`))))),
      open > 0 && h("button", { type: "button", className: "link-button", onclick: () => this.useAll() }, t("review.useall", { n: open })),
      this.used.length > 0 && h("span", { role: "status" }, t("review.used", { n: this.used.length }), " ",
        h("button", { type: "button", className: "link-button", onclick: () => this.undoAll() }, t("review.undo"))),
      this.items.length > PAGE && h("div", { className: "pager" },
        h("span", {}, t("review.page", { from: from + 1, to: Math.min(from + PAGE, this.items.length), n: this.items.length })),
        h("button", { type: "button", className: "btn", disabled: this.page === 0, onclick: () => turn(-1) }, t("review.previous")),
        h("button", { type: "button", className: "btn", disabled: this.page >= pages - 1, onclick: () => turn(1) }, t("review.next"))),
    ); // prettier-ignore
  }

  showList() {
    if (!this.items.length) {
      const coming = this.work.state === "running" && !this.work.answers.size;
      fill(this.list, h("p", { className: "empty" }, t(coming ? "empty.running" : `empty.${this.tab}`)));
      return;
    }
    const guesses = this.tab === "confirm" || this.tab === "decided";
    const heads = [
      ["at", t("review.row")],
      ["what", t("review.field")],
      ["", t("review.file")],
      ["", t("review.new")],
      ...(guesses ? [["", t("review.suggestion")], ["decide", ""]] : this.tab === "fixed" ? [] : [["", t("review.why")]]),
    ]; // prettier-ignore
    fill(this.list,
      h("table", { className: "ledger review" },
        h("thead", {}, h("tr", {}, heads.map(([className, text]) =>
          text ? h("th", { scope: "col", className }, text) : h("td", { className })))),
        h("tbody", {}, this.items.slice(this.page * PAGE, (this.page + 1) * PAGE).map((item) => this.line(item))))); // prettier-ignore
  }

  /** @param {Item} item @returns {HTMLTableRowElement} */
  line(item) {
    const { table, plan, answers, decisions } = this.work;
    const { kind } = item;
    const row = table.rows[item.row] ?? [];
    const answer = /** @type {Answer} */ (answers.get(item.row));
    const decision = decisions.get(keyOf(item));
    const read = (/** @type {boolean} */ suggested) => {
      const cells = cellsOf(row, answer, kind, plan.mapping, suggested);
      return lineOf((column) => cells.get(column) ?? row[column] ?? "", kind, plan.mapping);
    };
    const inFile = lineOf((column) => row[column] ?? "", kind, plan.mapping);
    const value = read(false);
    const guesses = this.tab === "confirm" || this.tab === "decided";
    const guess = guesses ? read(true) : "";
    const reasons = (answer[kind]?.reasons ?? []).map((reason) => reasonText(reason, kind)).join(", ");
    const why = reasons || (this.tab === "unchecked" ? t("unchecked.why") : "");
    const decide = (/** @type {boolean} */ use) => {
      this.countItem(item, -1);
      // Pressed again, the key takes the decision back.
      if (decision === use) decisions.delete(keyOf(item));
      else decisions.set(keyOf(item), use);
      this.countItem(item, 1);
      this.used = [];
      const next = this.line(item);
      line.replaceWith(next);
      /** @type {HTMLElement | null} */ (next.querySelector(`[data-use="${use}"]`))?.focus();
      this.showTabs();
      this.showTools();
      this.on.onDecide();
    };
    const key = (/** @type {boolean} */ use, /** @type {string} */ label, /** @type {string} */ text) =>
      h("button", {
        type: "button", className: "btn", "data-use": use, "aria-pressed": decision === use, "aria-label": `${label}: ${text}`,
        onclick: () => decide(use),
      }, label); // prettier-ignore
    const line = h("tr", {},
      h("td", { className: "at" }, number(item.row + 1)),
      h("td", { className: "what" }, t(`field.${kind}`)),
      h("td", { "data-label": t("review.file") }, inFile),
      h("td", { "data-label": t("review.new") }, marked(decision ? guess : value, inFile)),
      guesses && h("td", { className: "guess", "data-label": t("review.suggestion") }, marked(guess, value),
        reasons && h("span", { className: "why" }, reasons)),
      guesses && h("td", { className: "decide" },
        h("div", { className: "actions" }, key(true, t("review.use"), guess), key(false, t("review.keep"), value))),
      !guesses && this.tab !== "fixed" && h("td", { "data-label": t("review.why") }, why),
    ); // prettier-ignore
    return line;
  }

  useAll() {
    const rows = [...this.work.answers.values()];
    this.used = rows.flatMap((answer) => this.matching(itemsOf(answer)));
    this.decideAll(this.used, true);
  }

  undoAll() {
    const used = this.used;
    this.used = [];
    this.decideAll(used, undefined);
  }

  /** @param {Item[]} items @param {true | undefined} decision */
  decideAll(items, decision) {
    for (const item of items) {
      this.countItem(item, -1);
      if (decision) this.work.decisions.set(keyOf(item), decision);
      else this.work.decisions.delete(keyOf(item));
      this.countItem(item, 1);
    }
    this.showTabs();
    this.showTools();
    this.showList();
    this.on.onDecide();
  }

  /** @param {boolean} [asking] whether the file is really to be deleted */
  showFooter(asking = false) {
    const { on, work } = this;
    fill(this.footer,
      h("button", { type: "button", className: "link-button", onclick: on.onNew }, t("work.new")),
      !work.sample && !asking && h("button", { type: "button", className: "link-button", onclick: () => {
        this.showFooter(true);
        this.footer.querySelector("button:last-child")?.scrollIntoView({ block: "nearest" });
      } }, t("work.delete")),
      asking && h("div", { className: "actions", role: "alert" }, t("work.delete.sure"),
        h("button", { type: "button", className: "btn", onclick: on.onDelete }, t("work.delete.yes")),
        h("button", { type: "button", className: "btn", onclick: () => this.showFooter() }, t("work.delete.no")))); // prettier-ignore
  }
}
