// What goes into the new file: the API's answers and the visitor's decisions, put back into the columns the file has.

/** @typedef {import("./api.js").Address} Address */
/** @typedef {import("./api.js").Answer} Answer */
/** @typedef {import("./api.js").TextKind} TextKind */
/** @typedef {"address" | TextKind} Kind */
/** @typedef {import("./columns.js").Mapping} Mapping */
/** One value of one row, as the review lists it. @typedef {{ row: number, kind: Kind }} Item */
/** confirm: a guess nobody has decided on yet. @typedef {"confirm" | "decided" | "problem" | "fixed" | "unchecked" | "ok"} Bucket */
/** By "row:kind"; true: the suggestion is used, false: the value is kept. @typedef {Map<string, boolean>} Decisions */

/** @type {readonly Kind[]} */
export const KINDS = ["address", "first_name", "last_name", "name", "company", "email", "phone", "iban"];
const PARTS = /** @type {const} */ (["street", "number", "postcode", "city"]);

/** @param {Item} item */
export const keyOf = ({ row, kind }) => `${row}:${kind}`;

/** @param {Answer} answer @returns {Item[]} */
export function itemsOf(answer) {
  return KINDS.filter((kind) => answer[kind]).map((kind) => ({ row: answer.id, kind }));
}

/**
 * The suggestion as far as the file has room for it: a postcode is no use to one that holds none. null where
 * nothing is left of it.
 * @param {Answer} answer
 * @param {Kind} kind
 * @param {Mapping} mapping
 * @returns {Address | string | null}
 */
export function suggestionOf(answer, kind, mapping) {
  if (kind !== "address") return answer[kind]?.suggestion ?? null;
  const { value, suggestion } = answer.address ?? {};
  if (!value || !suggestion) return null;
  const fitting = { ...suggestion };
  if (mapping.postcode === undefined && !value.postcode) fitting.postcode = "";
  return PARTS.some((part) => fitting[part] !== value[part]) ? fitting : null;
}

/**
 * @param {readonly string[]} row
 * @param {Answer} answer
 * @param {Kind} kind
 * @param {Mapping} mapping
 * @param {boolean | undefined} decision
 * @returns {Bucket}
 */
export function bucketOf(row, answer, kind, mapping, decision) {
  const correction = answer[kind];
  if (!correction) return "ok";
  if (suggestionOf(answer, kind, mapping)) return decision === undefined ? "confirm" : "decided";
  if (correction.status === "ok" || correction.status === "unchecked" || correction.status === "problem") return correction.status;
  // A guess the file has no column for.
  if (correction.status === "suggested" && correction.reasons.length) return "problem";
  // The number taken out of the street changes nothing in a file that keeps the two in one column.
  return changes(row, cellsOf(row, answer, kind, mapping)) ? "fixed" : "ok";
}

/** @param {readonly string[]} row @param {Map<number, string>} cells */
const changes = (row, cells) => [...cells].some(([column, text]) => text !== (row[column] ?? ""));

/**
 * The cells of one value: as they are in the file, where the answer leaves them, and where its suggestion would.
 * @param {readonly string[]} row
 * @param {Answer} answer
 * @param {Kind} kind
 * @param {Mapping} mapping
 * @param {boolean} [suggested]
 * @returns {Map<number, string>} column and text
 */
export function cellsOf(row, answer, kind, mapping, suggested = false) {
  /** @type {Map<number, string>} */
  const cells = new Map();
  if (kind !== "address") {
    const correction = answer[kind];
    const column = mapping[kind];
    if (correction && column !== undefined) cells.set(column, (suggested && correction.suggestion) || correction.value);
    return cells;
  }
  const value = answer.address?.value;
  if (!value) return cells;
  const meant = suggested ? suggestionOf(answer, kind, mapping) : null;
  const address = /** @type {Address} */ (meant ?? value);
  for (const part of PARTS) {
    const column = mapping[part];
    // Empty only where the file has nothing there either, or something too long to send (records.recordOf).
    if (column !== undefined && address[part]) cells.set(column, address[part]);
  }
  // A number or a postcode without a column of its own goes back to the one it came from.
  if (mapping.number === undefined && mapping.street !== undefined && address.number) {
    cells.set(mapping.street, rejoined(row[mapping.street] ?? "", address.street, address.number, false));
  }
  if (mapping.postcode === undefined && mapping.city !== undefined && address.postcode) {
    cells.set(mapping.city, rejoined(row[mapping.city] ?? "", address.city, address.postcode, true));
  }
  return cells;
}

/**
 * "Hlvaná 1" with its parts corrected, in the order and with the comma it was written with.
 * @param {string} original
 * @param {string} main the street, or the city
 * @param {string} extra the number, or the postcode
 * @param {boolean} first where the original doesn't tell the order
 */
function rejoined(original, main, extra, first) {
  const words = original.trim().split(/\s+/);
  const bare = (/** @type {string[]} */ some) => some.join("").toLowerCase().replace(/^(?:č|nr|c|no|n)[.º°]/, "").replace(/[^\p{L}\p{N}/]/gu, "");
  const wanted = bare([extra]);
  for (let size = 1; size <= Math.min(3, words.length - 1); size += 1) {
    if (bare(words.slice(-size)) === wanted) {
      return main + (words[words.length - size - 1]?.endsWith(",") ? ", " : " ") + extra;
    }
  }
  for (let size = 1; size <= Math.min(3, words.length - 1); size += 1) {
    if (bare(words.slice(0, size)) === wanted) return extra + (words[size - 1]?.endsWith(",") ? ", " : " ") + main;
  }
  return first ? `${extra} ${main}`.trim() : `${main} ${extra}`.trim();
}

/**
 * One line to read: "Hlavná 1, 040 01 Košice".
 * @param {(column: number) => string} cell
 * @param {Kind} kind
 * @param {Mapping} mapping
 */
export function lineOf(cell, kind, mapping) {
  const at = (/** @type {keyof Mapping} */ field) => (mapping[field] === undefined ? "" : cell(mapping[field]));
  if (kind !== "address") return at(kind);
  const join = (/** @type {string[]} */ parts, /** @type {string} */ by) => parts.filter((part) => part.trim()).join(by);
  return join([join([at("street"), at("number")], " "), join([at("postcode"), at("city")], " ")], ", ");
}

/** The worst of a row's values stands for the row. */
const ORDER = /** @type {const} */ (["problem", "suggested", "unchecked", "fixed", "ok"]);

/**
 * @param {readonly string[]} row
 * @param {Answer} answer
 * @param {Kind} kind
 * @param {Mapping} mapping
 * @param {boolean | undefined} decision
 * @returns {typeof ORDER[number]}
 */
function statusOf(row, answer, kind, mapping, decision) {
  const bucket = bucketOf(row, answer, kind, mapping, decision);
  if (bucket === "confirm") return "suggested";
  if (bucket !== "decided") return bucket;
  if (decision) return "fixed";
  return answer[kind]?.reasons.length ? "problem" : "ok";
}

/**
 * Every changed cell of the new file, and for each row its status, the guesses nobody decided on and what is wrong.
 * @param {import("./table.js").Table} table
 * @param {Iterable<Answer>} answers
 * @param {Mapping} mapping
 * @param {Decisions} decisions
 * @param {{ kind: (kind: Kind) => string, reason: (reason: string, kind: Kind) => string }} words
 */
export function merged(table, answers, mapping, decisions, words) {
  /** @type {Map<number, Map<number, string>>} */
  const changed = new Map();
  /** @type {Map<number, string>} */
  const status = new Map();
  /** @type {Map<number, string>} */
  const suggestions = new Map();
  /** @type {Map<number, string>} */
  const notes = new Map();
  for (const answer of answers) {
    const row = table.rows[answer.id] ?? [];
    /** @type {Map<number, string>} */
    const cells = new Map();
    /** @type {Set<string>} */
    const states = new Set();
    /** @type {string[]} */
    const open = [];
    /** @type {string[]} */
    const wrong = [];
    for (const item of itemsOf(answer)) {
      const { kind } = item;
      const decision = decisions.get(keyOf(item));
      for (const [column, text] of cellsOf(row, answer, kind, mapping, decision)) {
        if (text !== (row[column] ?? "")) cells.set(column, text);
      }
      states.add(statusOf(row, answer, kind, mapping, decision));
      if (decision) continue;
      for (const reason of answer[kind]?.reasons ?? []) wrong.push(`${words.kind(kind)}: ${words.reason(reason, kind)}`);
      if (decision === undefined && suggestionOf(answer, kind, mapping)) {
        const meant = cellsOf(row, answer, kind, mapping, true);
        open.push(`${words.kind(kind)}: ${lineOf((column) => meant.get(column) ?? row[column] ?? "", kind, mapping)}`);
      }
    }
    if (cells.size) changed.set(answer.id, cells);
    const worst = ORDER.find((state) => states.has(state));
    if (worst) status.set(answer.id, worst);
    if (open.length) suggestions.set(answer.id, open.join("; "));
    if (wrong.length) notes.set(answer.id, wrong.join("; "));
  }
  return { changes: changed, status, suggestions, notes };
}
