import assert from "node:assert/strict";
import { test } from "node:test";
import { guessEncoding, parseCsv, readCsv, writeCsv } from "../js/csv.js";

const bytes = (/** @type {string} */ text) => new TextEncoder().encode(text);

test("quotes hold separators, line ends and quotes", () => {
  assert.deepEqual(parseCsv('a;"b;1"\r\n"say ""hi""";"two\nlines"\r\n', ";"), [["a", "b;1"], ['say "hi"', "two\nlines"]]);
});

test("empty cells stay, at the end of a line and of the file too", () => {
  assert.deepEqual(parseCsv("a,,\n,b,", ","), [["a", "", ""], ["", "b", ""]]); // prettier-ignore
  assert.deepEqual(parseCsv("a\n\nb", ","), [["a"], [""], ["b"]]);
});

test("a quote that never closes takes the rest of the file, and nothing breaks", () => {
  assert.deepEqual(parseCsv('a,"b\nc,d', ","), [["a", "b\nc,d"]]);
});

test("the separator is told from the columns, not from the commas in an address", () => {
  const text = "Meno;Adresa;Mesto\nJán;Hlavná 1, vchod B, 2. p.;Košice\nEva;Dlhá 2, 3, 4;Brno\n";
  const { rows, style } = readCsv(bytes(text));
  assert.equal(style.delimiter, ";");
  assert.deepEqual(rows[1], ["Ján", "Hlavná 1, vchod B, 2. p.", "Košice"]);
  assert.equal(readCsv(bytes("a\tb\n1\t2")).style.delimiter, "\t");
  assert.equal(readCsv(bytes("only\none\ncolumn")).rows[1]?.length, 1);
});

test("Excel's sep= line names the separator and is no row", () => {
  const { rows, style } = readCsv(bytes("sep=|\r\na|b\r\n"));
  assert.deepEqual([rows, style.delimiter, style.newline], [[["a", "b"]], "|", "\r\n"]);
});

test("a file that isn't UTF-8 is read in the code page of the browser's language", () => {
  const kosice = Uint8Array.of(0x4b, 0x6f, 0x9a, 0x69, 0x63, 0x65, 0x2c, 0xbe);
  assert.equal(guessEncoding(kosice, ["sk-SK"]), "windows-1250");
  assert.equal(guessEncoding(kosice, ["de-DE"]), "windows-1252");
  assert.deepEqual(readCsv(kosice, { languages: ["sk"] }).rows, [["Košice", "ľ"]]);
  assert.deepEqual(readCsv(Uint8Array.of(0xff, 0xfe, 0x61, 0, 0x2c, 0, 0x62, 0)).rows, [["a", "b"]]);
});

test("what is written reads back the same, with a byte order mark for Excel", () => {
  const rows = [["a", "b;c", 'd"e'], [" spaced", "two\nlines", ""]]; // prettier-ignore
  const text = writeCsv(rows, { delimiter: ";", newline: "\r\n" });
  assert.ok(text.startsWith("\uFEFF"));
  assert.deepEqual(readCsv(bytes(text)).rows, rows);
});
