import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { runInThisContext } from "node:vm";
import { UnreadableFile, readTable, useSheetJs, writeTable } from "../js/table.js";

/** @type {any} */
let xlsx;
before(() => {
  runInThisContext(readFileSync(new URL("../vendor/xlsx.mini.min.js", import.meta.url), "utf8"));
  xlsx = /** @type {any} */ (globalThis).XLSX;
  useSheetJs(xlsx);
});

const encode = (/** @type {string} */ text) => new TextEncoder().encode(text);

function workbook() {
  const sheet = xlsx.utils.aoa_to_sheet([["Town", "ZIP", "Phone", "Since", "Total"], ["Kosice", 4001, 421905123456, null, 12.5], [], ["Brno", "602 00"]]); // prettier-ignore
  sheet.B2.z = "00000";
  sheet.D2 = { t: "n", v: 45000, z: "yyyy-mm-dd" };
  sheet.E4 = { t: "n", v: 25, f: "E2*2" };
  const book = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet([[]]), "Empty");
  xlsx.utils.book_append_sheet(book, sheet, "Customers");
  return new Uint8Array(xlsx.write(book, { type: "array", bookType: "xlsx" }));
}

test("a workbook is read as it looks: the postcode's zero, the phone number's digits", async () => {
  const table = await readTable("list.xlsx", workbook());
  assert.deepEqual([table.sheet, table.sheets, table.head, table.width], ["Customers", ["Empty", "Customers"], 0, 5]);
  assert.deepEqual(table.rows[1], ["Kosice", "04001", "421905123456", "2023-03-15", "12.5"]);
  assert.deepEqual(table.rows[2], []);
});

test("the workbook comes back with its other cells, sheets and formulas as they were", async () => {
  const bytes = workbook();
  const table = await readTable("list.xlsx", bytes);
  const added = [{ name: "status", cells: new Map([[1, "corrected"]]) }];
  const file = await writeTable(table, bytes, new Map([[1, new Map([[0, "Košice"], [2, "+421905123456"]])]]), added); // prettier-ignore
  assert.equal(file.name, "list-cleaned.xlsx");
  const book = xlsx.read(file.data, { type: "array", cellNF: true });
  const sheet = book.Sheets.Customers;
  assert.deepEqual(book.SheetNames, ["Empty", "Customers"]);
  assert.deepEqual([sheet.A2.v, sheet.C2.v, sheet.C2.t], ["Košice", "+421905123456", "s"]);
  assert.deepEqual([sheet.B2.v, sheet.B2.w, sheet.D2.w, sheet.E2.v, sheet.E4.f], [4001, "04001", "2023-03-15", 12.5, "E2*2"]);
  assert.deepEqual([sheet.F1.v, sheet.F2.v, sheet.F4], ["status", "corrected", undefined]);
});

test("a CSV comes back with its separator, its empty lines and its rows in place", async () => {
  const bytes = encode('\nTown;Note\nKosice;"a;b"\n\nBrno\n');
  const table = await readTable("list.csv", bytes);
  assert.equal(table.head, 1);
  const added = [{ name: "status", cells: new Map([[2, "corrected"], [4, "ok"]]) }]; // prettier-ignore
  const file = await writeTable(table, bytes, new Map([[2, new Map([[0, "Košice"]])]]), added);
  assert.equal(file.data, '\uFEFF\nTown;Note;status\nKošice;"a;b";corrected\n\nBrno;;ok\n'.replace("Kosice", "Košice"));
  assert.equal((await writeTable(table, bytes, new Map(), [])).data, '\uFEFF\nTown;Note\nKosice;"a;b"\n\nBrno\n');
});

test("a file without column names has no head", async () => {
  assert.equal((await readTable("x.csv", encode("a,b\n"), { header: false })).head, -1);
});

test("what can't be read says why", async () => {
  const why = (/** @type {Uint8Array} */ bytes) => readTable("x", bytes).then(() => "", (error) => error instanceof UnreadableFile && error.message);
  assert.equal(await why(encode("\n\n")), "empty");
  assert.equal(await why(Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0)), "xls");
  assert.equal(await why(Uint8Array.of(0x50, 0x4b, 3, 4, 9, 9)), "damaged");
});
