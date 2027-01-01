// The page: a file comes in, its columns are named, the records are checked, and the new file goes out.

import { ApiError } from "./api.js";
import { showColumns } from "./columns-view.js";
import { guessColumns } from "./columns.js";
import { DAILY_LIMIT } from "./config.js";
import { readCountry } from "./countries.js";
import { byId, fill, h } from "./dom.js";
import { language, setLanguage, site, t } from "./i18n.js";
import { merged } from "./merge.js";
import { estimate } from "./records.js";
import { run } from "./run.js";
import { SAMPLE_ANSWERS, SAMPLE_CSV } from "./sample.js";
import { store } from "./store.js";
import { UnreadableFile, readTable, writeTable } from "./table.js";
import { WorkView, reasonText } from "./work-view.js";

/** @typedef {import("./work-view.js").Work} Work */
/** @typedef {import("./store.js").Job} Job */
/** @typedef {import("./table.js").ReadOptions} ReadOptions */

/** @typedef {Work["source"]} Source */
/** @typedef {import("./table.js").Table} Table */

const STAGES = /** @type {const} */ (["start", "columns", "work"]);
const REQUESTS_PER_RECORD = 4;

/** @type {typeof STAGES[number]} */
let stage = "start";
/** @type {Source | null} */
let source = null;
/** @type {Table | null} */
let table = null;
/** @type {import("./records.js").Plan} */
let plan = { mapping: {}, country: "" };
let key = "";
/** @type {Work | null} */
let work = null;
/** @type {WorkView | null} */
let view = null;
/** Whose progress the browser keeps. A batch that comes back for any other is let go. @type {Work | null} */
let owner = null;
/** The file this browser holds from before. @type {Job | undefined} */
let kept;

/** @param {typeof STAGES[number]} name */
function show(name) {
  const moved = stage !== name;
  stage = name;
  for (const each of STAGES) {
    byId(each).hidden = each !== name;
    // Two screens have a field for the key; only the one that is shown may hold it.
    if (each !== name && each !== "start") fill(byId(each));
  }
  render();
  if (!moved) return;
  scrollTo(0, 0);
  const title = byId(name).querySelector("h1");
  title?.setAttribute("tabindex", "-1");
  title?.focus({ preventScroll: true });
}

function render() {
  if (stage === "start") renderResume();
  if (stage === "columns" && table && source) {
    const replaces = kept && kept.done < kept.records ? kept.name : "";
    showColumns(byId("columns"), { table, plan, key, sample: source.sample, replaces }, {
      onRead: (options) => void read({ ...source?.reading, ...options }),
      onPlan: (changed) => {
        plan = changed;
        render();
      },
      onKey: (typed) => (key = typed),
      onStart: () => void start(),
      onOther: () => show("start"),
    }); // prettier-ignore
  }
  if (stage === "work" && work) {
    view = new WorkView(byId("work"), work, {
      onKey: (typed) => {
        key = typed;
        if (work) work.key = typed;
      },
      onPause: () => work?.running?.abort(),
      onContinue: () => void carryOn(),
      onDownload: (columns) => void download(columns),
      onDecide: () => {
        view?.progress();
        if (work && work === owner) void store.save(job(work));
      },
      onNew: leave,
      onDelete: () => void remove(),
    });
  }
}

/** The texts index.html holds in English. */
function renderStatic() {
  document.title = t("page.title");
  const values = { limit: DAILY_LIMIT, records: DAILY_LIMIT / REQUESTS_PER_RECORD };
  for (const element of document.querySelectorAll("[data-t]")) {
    element.textContent = t(/** @type {any} */ (/** @type {HTMLElement} */ (element).dataset.t), values);
  }
  for (const link of /** @type {NodeListOf<HTMLAnchorElement>} */ (document.querySelectorAll("[data-site]"))) {
    link.href = site(link.dataset.site ?? "/");
  }
  byId(/** @type {string} */ ("language")).setAttribute("lang", language);
  /** @type {HTMLSelectElement} */ (byId("language")).value = language;
}

function renderResume() {
  const card = byId("resume");
  card.hidden = !kept;
  if (!kept) return;
  fill(card,
    h("p", { className: "resume-title" }, t("resume.title", { name: kept.name })),
    h("p", {}, t("resume.text", { done: kept.done, records: kept.records })),
    h("div", { className: "actions" },
      h("button", { type: "button", className: "btn", onclick: () => void reopen() }, t("resume.open")),
      h("button", { type: "button", className: "link-button", onclick: () => void remove() }, t("work.delete")))); // prettier-ignore
}

/** @param {string} text @param {boolean} [failed] */
function fileStatus(text, failed = false) {
  const status = byId("file-status");
  status.textContent = text;
  status.classList.toggle("failed", failed);
}

/** @param {string} name @param {Uint8Array} bytes @param {boolean} [sample] */
async function open(name, bytes, sample = false) {
  source = { name, bytes, reading: {}, sample };
  fileStatus(t("start.reading"));
  // The word is painted before a large workbook holds the page up.
  await new Promise((resolve) => setTimeout(resolve, 30));
  await read({});
}

/** @param {ReadOptions} reading */
async function read(reading) {
  if (!source) return;
  try {
    const before = table;
    table = await readTable(source.name, source.bytes, reading);
    source.reading = reading;
    const same = stage === "columns" && before?.width === table.width && before.sheet === table.sheet;
    // Another encoding leaves the columns where they are; another separator or sheet doesn't.
    if (!same) plan = { mapping: guessColumns(header(table), table.rows.slice(table.head + 1)), country: home() };
    fileStatus("");
    show("columns");
  } catch (error) {
    const why = error instanceof UnreadableFile ? error.message : "file";
    if (!(error instanceof UnreadableFile)) console.error(error);
    table = null;
    show("start");
    fileStatus(t(/** @type {any} */ (`error.${why}`)), true);
  }
}

/** @param {Table} from */
const header = (from) => (from.head < 0 ? [] : (from.rows[from.head] ?? []));

/** The country of the visitor's own browser, the likeliest one of their customers. */
function home() {
  const region = navigator.languages.map((tag) => new Intl.Locale(tag)).find((tag) => tag.region)?.region;
  const spoken = { sk: "sk", cs: "cz" }[language];
  return spoken ?? readCountry(region ?? "");
}

async function start() {
  if (!source || !table) return;
  work = workOn(table, source, estimate(table, plan).records, table.head + 1);
  if (source.sample) {
    for (const answer of SAMPLE_ANSWERS) work.answers.set(answer.id, answer);
    work.state = "done";
    show("work");
    return;
  }
  owner = work;
  kept = job(work);
  await store.begin(kept, source.bytes);
  work.saved = store.works;
  work.state = "running";
  show("work");
  await carryOn();
}

/** @param {Table} of @param {Source} from @param {number} records @param {number} next @returns {Work} */
function workOn(of, from, records, next) {
  return {
    table: of, source: from, plan, key, records, next, sample: from.sample,
    answers: new Map(), decisions: new Map(),
    state: "paused", running: null, wait: null, error: null, quota: null, saved: store.works,
  }; // prettier-ignore
}

/** What the browser keeps of it. @param {Work} of @returns {Job} */
function job({ source: { name, reading }, plan: chosen, next, records, answers, decisions }) {
  return { name, reading, plan: chosen, next, records, done: answers.size, decisions: [...decisions] };
}

async function carryOn() {
  const current = work;
  if (!current || current.running) return;
  current.running = new AbortController();
  const { signal } = current.running;
  Object.assign(current, { state: "running", error: null, wait: null });
  view?.progress();
  const shown = () => (work === current ? view : null);
  try {
    await run({ table: current.table, plan: current.plan, key: current.key, from: current.next, signal }, {
      onBatch: async (answers, next, quota) => {
        for (const answer of answers) current.answers.set(answer.id, answer);
        current.next = next;
        current.wait = null;
        current.quota = quota ?? current.quota;
        if (current === owner) {
          kept = job(current);
          await store.advance(kept, answers);
          current.saved = store.works;
        }
        shown()?.add(answers);
      },
      onWait: (until, usedUp) => {
        current.wait = { until, usedUp };
        shown()?.progress();
      },
    }); // prettier-ignore
    current.state = "done";
  } catch (error) {
    current.state = "paused";
    if (!signal.aborted) {
      current.error = error instanceof ApiError ? error : new ApiError("connection", String(error));
      if (!(error instanceof ApiError)) console.error(error);
    }
  }
  current.running = null;
  current.wait = null;
  shown()?.progress();
  shown()?.showList();
  if (stage === "start") renderResume();
}

/** The file from before, where it was left. */
async function reopen() {
  const before = await store.job();
  const bytes = await store.file();
  if (!before || !bytes) {
    kept = undefined;
    renderResume();
    return;
  }
  source = { name: before.name, bytes, reading: before.reading, sample: false };
  table = await readTable(before.name, bytes, before.reading);
  plan = before.plan;
  work = workOn(table, source, before.records, before.next);
  for (const answer of await store.answers()) work.answers.set(answer.id, answer);
  work.decisions = new Map(before.decisions);
  if (before.next >= table.rows.length) work.state = "done";
  owner = work;
  show("work");
}

/** @param {boolean} columns whether to add those with the status and the notes */
async function download(columns) {
  if (!source || !work) return;
  const words = { kind: (/** @type {import("./merge.js").Kind} */ kind) => t(`field.${kind}`), reason: reasonText };
  const { changes, status, suggestions, notes } = merged(work.table, work.answers.values(), work.plan.mapping, work.decisions, words);
  const added = [
    { name: t("file.status"), cells: new Map([...status].map(([row, state]) => [row, t(/** @type {any} */ (`status.${state}`))])) },
    { name: t("file.suggestion"), cells: suggestions },
    { name: t("file.notes"), cells: notes },
  ];
  const file = await writeTable(work.table, source.bytes, changes, columns ? added : []);
  const link = h("a", { href: URL.createObjectURL(new Blob([file.data], { type: file.type })), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Back to the first screen. What is unfinished stays in the browser, the batch on its way included. */
function leave() {
  work?.running?.abort();
  work = view = table = source = null;
  show("start");
}

/** The first screen comes back only when the browser holds nothing any more: the tab may be closed right away. */
async function remove() {
  work?.running?.abort();
  owner = null;
  await store.clear();
  kept = undefined;
  work = view = table = source = null;
  show("start");
}

function listen() {
  const input = /** @type {HTMLInputElement} */ (byId("file"));
  const take = async (/** @type {File | undefined} */ file) => {
    if (file) await open(file.name, new Uint8Array(await file.arrayBuffer()));
  };
  input.addEventListener("change", () => {
    void take(input.files?.[0]);
    // The same file can be chosen again.
    input.value = "";
  });
  const drop = byId("drop");
  // A file dropped beside the card would otherwise open in the page's place.
  addEventListener("dragover", (event) => {
    event.preventDefault();
    drop.classList.toggle("over", drop.contains(/** @type {Node} */ (event.target)));
  });
  addEventListener("drop", (event) => {
    event.preventDefault();
    drop.classList.remove("over");
    if (stage === "start") void take(event.dataTransfer?.files[0]);
  });
  byId("sample").addEventListener("click", () => void open("customers.csv", new TextEncoder().encode(SAMPLE_CSV), true));
  byId("language").addEventListener("change", (event) => {
    setLanguage(/** @type {HTMLSelectElement} */ (event.target).value);
    renderStatic();
    render();
  });
}

setLanguage();
renderStatic();
listen();
kept = await store.job();
renderResume();
