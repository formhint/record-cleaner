import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { ApiError } from "../js/api.js";
import { run } from "../js/run.js";

/** What the API answers next, or the last of them again. @type {((records: { id: number }[]) => Response)[]} */
let answers = [];
/** @type {{ ids: number[], key: string | null }[]} */
let calls = [];
/** @type {number[]} */
let waits = [];

const ok = (left = 1000) => (/** @type {{ id: number }[]} */ records) =>
  Response.json({ motd: "", data: records.map(({ id }) => ({ id })) }, { headers: { "X-Quota-Limit": "50000", "X-Quota-Remaining": String(left) } });
const refuse = (/** @type {number} */ status, detail = "", /** @type {Record<string, string>} */ headers = {}) => () =>
  Response.json({ data: null, detail }, { status, headers });

beforeEach(() => {
  [answers, calls, waits] = [[ok()], [], []];
  mock.method(globalThis, "fetch", async (/** @type {string} */ url, /** @type {RequestInit} */ init) => {
    assert.equal(url, "https://api.formhint.com/api/correct");
    const { records } = JSON.parse(String(init.body));
    calls.push({ ids: records.map((/** @type {{ id: number }} */ { id }) => id), key: new Headers(init.headers).get("Authorization") });
    return (answers.length > 1 ? answers.shift() : answers[0])?.(records);
  });
  // Waits take no time, and the clock moves by as much as they were asked for.
  mock.timers.enable({ apis: ["Date"], now: 0 });
  mock.method(globalThis, "setTimeout", (/** @type {() => void} */ done, ms = 0) => {
    mock.timers.tick(ms);
    queueMicrotask(done);
  });
});
afterEach(() => mock.reset());
afterEach(() => mock.timers.reset());

/** @param {number} rows @param {AbortController} [stop] */
async function check(rows, stop = new AbortController()) {
  const table = { kind: /** @type {const} */ ("csv"), name: "x", head: 0, width: 1, rows: [["Email"], ...Array.from({ length: rows }, (_, n) => [`a${n}@example.com`])] };
  /** @type {number[]} */
  const done = [];
  const job = { table, plan: { mapping: { email: 0 }, country: "" }, key: "pk_x", from: 1, signal: stop.signal };
  await run(job, {
    onBatch: (batch) => void done.push(...batch.map(({ id }) => id)),
    onWait: (until) => void waits.push((until - Date.now()) / 1000),
  });
  return done;
}

test("every record is asked about once, a hundred at a time, with the key in a header", async () => {
  assert.equal((await check(250)).length, 250);
  assert.deepEqual(calls.map(({ ids }) => ids.length), [100, 100, 50]);
  assert.equal(calls[0]?.key, "Bearer pk_x");
});

test("the last requests of a day are used, and the rest waits for the next one", async () => {
  answers = [ok(30), ok(0), refuse(429, "daily quota of this API key used up", { "Retry-After": "3600", "X-Quota-Remaining": "0" }), ok()];
  assert.equal((await check(200)).length, 200);
  assert.deepEqual(calls.map(({ ids }) => ids.length), [100, 30, 1, 70]);
  assert.deepEqual(waits, [3600]);
});

test("a batch the quota is too small for is made smaller before the day is given up", async () => {
  const needs = refuse(429, "this batch needs 100 calls", { "Retry-After": "3600" });
  answers = [needs, ok(0), ok()];
  assert.equal((await check(100)).length, 100);
  assert.deepEqual(calls.map(({ ids }) => ids.length), [100, 25, 1, 74]);
  assert.deepEqual(waits, []);
});

test("the limit per minute is waited out", async () => {
  answers = [refuse(429, "", { "Retry-After": "12" }), ok()];
  assert.equal((await check(3)).length, 3);
  assert.deepEqual(waits, [12]);
});

test("a server in trouble is asked again a few times, then the run stops where it is", async () => {
  answers = [refuse(502), refuse(520), ok()];
  assert.equal((await check(3)).length, 3);
  answers = [refuse(502)];
  await assert.rejects(check(3), (error) => error instanceof ApiError && error.why === "server");
});

test("a refused key stops at once and says which of the three it is", async () => {
  const why = async (/** @type {number} */ status, /** @type {string} */ detail) => {
    answers = [refuse(status, detail)];
    return check(3).then(() => "", (error) => error.why);
  };
  assert.equal(await why(401, "unknown API key"), "key");
  assert.equal(await why(403, "this call needs an API key with no sites, kept on your server"), "sites");
  assert.equal(await why(403, "this API key is not allowed on this site"), "sites");
  assert.equal(await why(403, "account blocked"), "blocked");
  assert.equal(calls.length, 4);
});

test("a pause lets the batch on its way come back", async () => {
  const stop = new AbortController();
  answers = [(records) => (stop.abort(), ok()(records))];
  /** @type {number[]} */
  const done = [];
  const table = { kind: /** @type {const} */ ("csv"), name: "x", head: -1, width: 1, rows: Array.from({ length: 150 }, () => ["a@b.sk"]) };
  const job = { table, plan: { mapping: { email: 0 }, country: "" }, key: "pk_x", from: 0, signal: stop.signal };
  await assert.rejects(run(job, { onBatch: (batch) => void done.push(batch.length), onWait: () => {} }), { name: "AbortError" });
  assert.deepEqual([done, calls.length], [[100], 1]);
});
