// The run over a file: batch after batch, as many as the key's day allows, and on from there when it has more.

import { ApiError, BATCH_RECORDS, correct } from "./api.js";
import { costOf, isEmpty, recordOf } from "./records.js";

/** @typedef {import("./api.js").Answer} Answer */
/** @typedef {import("./api.js").Quota} Quota */
/**
 * @typedef {object} Hooks
 * @property {(answers: Answer[], next: number, quota: Quota | null) => Promise<void> | void} onBatch next: the row
 *   to go on from
 * @property {(until: number, usedUp: boolean) => void} onWait a time in milliseconds
 */

const RETRY_SECONDS = [2, 5, 15, 30];
// A limit per minute is over within one; anything longer is the key's day.
const SHORT_WAIT_SECONDS = 90;
// A sleeping laptop stops a long timer, so the clock is asked again and again.
const LOOK_EVERY_MS = 20_000;

/** @param {number} until @param {AbortSignal} signal */
async function waitUntil(until, signal) {
  for (let left = until - Date.now(); left > 0; left = until - Date.now()) {
    signal.throwIfAborted();
    await new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", done);
        resolve(undefined);
      };
      const timer = setTimeout(done, Math.min(left, LOOK_EVERY_MS));
      signal.addEventListener("abort", done);
    });
  }
  signal.throwIfAborted();
}

/**
 * The next records from a row on: at most `most` of them, and no dearer together than `left` requests.
 * @param {import("./table.js").Table} table
 * @param {import("./records.js").Plan} plan
 * @param {number} from
 * @param {number} most
 * @param {number} left
 */
export function batchFrom(table, plan, from, most = BATCH_RECORDS, left = Infinity) {
  /** @type {import("./records.js").ApiRecord[]} */
  const records = [];
  let cost = 0;
  let next = from;
  for (; next < table.rows.length && records.length < most; next += 1) {
    const record = recordOf(table.rows[next] ?? [], next, plan);
    if (isEmpty(record)) continue;
    if (cost + costOf(record) > left) break;
    records.push(record);
    cost += costOf(record);
  }
  return { records, next };
}

/**
 * Resolves when the last row is done; throws an ApiError that waiting doesn't solve, or the signal's reason.
 * @param {{ table: import("./table.js").Table, plan: import("./records.js").Plan, key: string, from: number, signal: AbortSignal }} job
 * @param {Hooks} hooks
 */
export async function run({ table, plan, key, from, signal }, { onBatch, onWait }) {
  let left = Infinity;
  let most = BATCH_RECORDS;
  let failures = 0;
  while (from < table.rows.length) {
    signal.throwIfAborted();
    const { records, next } = batchFrom(table, plan, from, most, left);
    if (!records.length) {
      if (next >= table.rows.length) return onBatch([], next, null);
      // The next record costs more than is left. The API knows when the day is over, so it is asked.
      left = Infinity;
      most = 1;
      continue;
    }
    try {
      const { answers, quota } = await correct(key, records);
      failures = 0;
      most = BATCH_RECORDS;
      left = quota?.left ?? Infinity;
      from = next;
      await onBatch(answers, next, quota);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.why === "wait") {
        const usedUp = error.seconds > SHORT_WAIT_SECONDS;
        // Too little left for this batch may still do for a smaller one.
        if (usedUp && !error.usedUp && records.length > 1) {
          most = Math.ceil(records.length / 4);
          continue;
        }
        const until = Date.now() + error.seconds * 1000;
        onWait(until, usedUp);
        await waitUntil(until, signal);
        left = Infinity;
        most = BATCH_RECORDS;
      } else if (error.why === "connection" || error.why === "server") {
        const seconds = RETRY_SECONDS[failures];
        if (seconds === undefined) throw error;
        failures += 1;
        await waitUntil(Date.now() + seconds * 1000, signal);
      } else {
        throw error;
      }
    }
  }
}
