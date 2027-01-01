import assert from "node:assert/strict";
import { test } from "node:test";
import { bucketOf, cellsOf, merged } from "../js/merge.js";

/** @typedef {import("../js/api.js").Answer} Answer */

const JOINED = { street: 0, city: 1 };
const APART = { street: 0, number: 1, postcode: 2, city: 3 };
/**
 * @param {[string, string, string, string]} value
 * @param {[string, string, string, string] | null} [suggestion]
 * @param {Partial<import("../js/api.js").Correction<import("../js/api.js").Address>>} [more]
 * @returns {Answer}
 */
function address(value, suggestion = null, more = {}) {
  const parts = (/** @type {[string, string, string, string]} */ [street, number, postcode, city]) => ({ street, number, postcode, city });
  const status = suggestion ? "suggested" : "fixed";
  return { id: 1, address: { status, value: parts(value), suggestion: suggestion && parts(suggestion), fixes: [], reasons: [], ...more } };
}
/** @param {string[]} row @param {Answer} answer @param {import("../js/columns.js").Mapping} mapping @param {boolean} [suggested] */
function after(row, answer, mapping, suggested) {
  const cells = cellsOf(row, answer, "address", mapping, suggested);
  return row.map((cell, column) => cells.get(column) ?? cell);
}

test("a house number without a column of its own stays with the street, where it was written", () => {
  const berlin = address(["Friedrichstraße", "43", "", "Berlin"]);
  assert.deepEqual(after(["Friedrichstrasse  43", "Berlin"], berlin, JOINED), ["Friedrichstraße 43", "Berlin"]);
  const paris = address(["Rue de Rivoli", "12", "", "Paris"]);
  assert.deepEqual(after(["12 rue de Rivoli", "Paris"], paris, JOINED), ["12 Rue de Rivoli", "Paris"]);
  assert.deepEqual(after(["Via Roma, 10", "Torino"], address(["Via Roma", "10", "", "Torino"]), JOINED), ["Via Roma, 10", "Torino"]);
  assert.deepEqual(after(["17. novembra č. 1", "Prešov"], address(["17. novembra", "1", "", "Prešov"]), JOINED), ["17. novembra 1", "Prešov"]);
  assert.deepEqual(after(["Hlavna 12 A", "Košice"], address(["Hlavná", "12 A", "", "Košice"]), JOINED), ["Hlavná 12 A", "Košice"]);
});

test("a number and a postcode with their own columns move into them", () => {
  const found = address(["Mariahilfer Straße", "77", "1060", "Wien"]);
  assert.deepEqual(after(["Mariahilfer Strasse 77", "", "", "1060 Wien"], found, APART), ["Mariahilfer Straße", "77", "1060", "Wien"]);
});

test("a postcode without a column of its own stays with the town", () => {
  const found = address(["Hlavná", "1", "040 01", "Košice"]);
  assert.deepEqual(after(["Hlavná 1", "04001 Kosice"], found, JOINED), ["Hlavná 1", "040 01 Košice"]);
  assert.deepEqual(after(["Hlavná 1", "Kosice, 04001"], found, JOINED), ["Hlavná 1", "Košice, 040 01"]);
});

test("a guess goes in only when it is asked for, and not where the file has no room for it", () => {
  const typo = address(["Hlvaná", "1", "", "Košice"], ["Hlavná", "1", "040 01", "Košice"]);
  assert.deepEqual(after(["Hlvaná 1", "Kosice"], typo, JOINED), ["Hlvaná 1", "Košice"]);
  assert.deepEqual(after(["Hlvaná 1", "Kosice"], typo, JOINED, true), ["Hlavná 1", "Košice"]);
  const onlyPostcode = address(["Hlavná", "1", "", "Košice"], ["Hlavná", "1", "040 01", "Košice"]);
  assert.equal(bucketOf(["Hlavná 1", "Košice"], onlyPostcode, "address", JOINED, undefined), "ok");
  assert.equal(bucketOf(["Hlavná", "1", "", "Košice"], onlyPostcode, "address", APART, undefined), "confirm");
  assert.equal(bucketOf(["Hlavná", "1", "", "Košice"], onlyPostcode, "address", APART, false), "decided");
});

test("a correction that changes no cell is none", () => {
  assert.equal(bucketOf(["Obchodná 24", "Bratislava"], address(["Obchodná", "24", "", "Bratislava"]), "address", JOINED, undefined), "ok");
});

test("a part too long to send is not wiped", () => {
  const long = "x".repeat(130);
  assert.deepEqual(after([long, "1", "", "Kosice"], address(["", "1", "", "Košice"]), APART), [long, "1", "", "Košice"]);
});

test("the new file's cells, and its columns with the status, the open guesses and the reasons", () => {
  /** @type {Answer} */
  const answer = {
    ...address(["Hlvaná", "1", "040 01", "Košice"], ["Hlavná", "1", "040 01", "Košice"], { reasons: ["street_unknown"] }),
    email: { status: "problem", value: "jan@example", suggestion: null, fixes: [], reasons: ["syntax"] },
    first_name: { status: "suggested", value: "Pert", suggestion: "Petr", fixes: ["typo"], reasons: [] },
  };
  const mapping = { ...APART, email: 4, first_name: 5 };
  const row = ["Hlvaná", "1", "04001", "Kosice", "jan@example", "PERT"];
  const table = { kind: /** @type {const} */ ("csv"), name: "x.csv", rows: [[], row], head: 0, width: 6 };
  const words = { kind: String, reason: (/** @type {string} */ reason) => reason };
  const merge = (/** @type {[string, boolean][]} */ ...decisions) => merged(table, [answer], mapping, new Map(decisions), words);

  const open = merge();
  assert.deepEqual([...(open.changes.get(1) ?? [])], [[2, "040 01"], [3, "Košice"], [5, "Pert"]]); // prettier-ignore
  assert.equal(open.status.get(1), "problem");
  assert.equal(open.suggestions.get(1), "address: Hlavná 1, 040 01 Košice; first_name: Petr");
  assert.equal(open.notes.get(1), "address: street_unknown; email: syntax");

  const decided = merge(["1:address", true], ["1:first_name", false]);
  assert.equal(decided.changes.get(1)?.get(0), "Hlavná");
  assert.equal(decided.changes.get(1)?.get(5), "Pert");
  assert.equal(decided.suggestions.get(1), undefined);
  assert.equal(decided.notes.get(1), "email: syntax");
});
