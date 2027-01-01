import assert from "node:assert/strict";
import { test } from "node:test";
import { estimate, isEmpty, recordOf } from "../js/records.js";
import { batchFrom } from "../js/run.js";

/** @type {import("../js/records.js").Plan} */
const plan = { mapping: { first_name: 0, street: 1, city: 2, cc: 3, email: 4 }, country: "sk" };
const table = (/** @type {string[][]} */ ...rows) => ({ kind: /** @type {const} */ ("csv"), name: "x.csv", rows: [["head"], ...rows], head: 0, width: 5 });

test("a row goes as it is written, with its own country or the one set for all", () => {
  assert.deepEqual(recordOf([" Ján ", "Hlavná 1", "Košice", "", ""], 7, plan), { id: 7, first_name: " Ján ", street: "Hlavná 1", city: "Košice", cc: "sk" });
  assert.equal(recordOf(["", "", "Praha", "Česko"], 1, plan).cc, "cz");
  // A country that can't be read isn't taken for the one set for all.
  assert.equal(recordOf(["", "", "Praha", "Čekso"], 1, plan).cc, undefined);
});

test("what the API would refuse the whole batch for stays at home", () => {
  assert.deepEqual(recordOf(["", "x".repeat(121), "Košice"], 1, plan), { id: 1, city: "Košice", cc: "sk" });
});

test("a record with a country alone has nothing to send", () => {
  assert.ok(isEmpty({ id: 1, cc: "sk" }));
  assert.ok(!isEmpty({ id: 1, city: "Košice" }));
});

test("the estimate counts records and what can't be checked", () => {
  const found = estimate(table(["Ján", "Hlavná 1", "Košice", "SK", "a@b.sk"], ["", "", "", "", ""], ["Eva", "Dlhá", "Brno", "Čekso", ""]), { ...plan, country: "" });
  assert.deepEqual(found, { records: 2, withoutCountry: 0, countries: [["sk", 1]], unread: [["Čekso", 1]] });
  assert.equal(estimate(table(["", "Dlhá", "Brno"]), { ...plan, country: "" }).withoutCountry, 1);
});

test("a batch holds as many records as it may, and skips empty rows", () => {
  const rows = table(["A", "", "", "", "a@b.sk"], [], ["B", "", "", "", "b@b.sk"], ["C"]);
  assert.deepEqual(batchFrom(rows, plan, 1, 2).records.map(({ id }) => id), [1, 3]);
  assert.equal(batchFrom(rows, plan, 1, 2).next, 4);
  assert.deepEqual(batchFrom(rows, plan, 1, 0), { records: [], next: 1 });
});
