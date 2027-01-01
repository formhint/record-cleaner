// A file as a table of text, whichever of the two kinds it is, and the corrected file made from it.
//
// Rows keep the numbers they have in the file, so "row 14" on the page is row 14 in Excel. A spreadsheet is read by
// SheetJS (vendor/), which is loaded only when somebody opens one.

import { readCsv, writeCsv } from "./csv.js";

/**
 * @typedef {object} Table
 * @property {"csv" | "xlsx"} kind
 * @property {string} name the file's
 * @property {string[][]} rows every row of the file, the empty ones too; a row may end early
 * @property {number} head the index of the row with the column names, or -1
 * @property {number} width
 * @property {import("./csv.js").CsvStyle} [style] of a CSV
 * @property {string[]} [sheets] of a spreadsheet: its sheets, and the one read
 * @property {string} [sheet]
 */
/** @typedef {{ encoding?: string, delimiter?: string, sheet?: string, header?: boolean }} ReadOptions */

export class UnreadableFile extends Error {}

/**
 * @param {string} name
 * @param {Uint8Array} bytes
 * @param {ReadOptions} [options]
 * @returns {Promise<Table>}
 */
export async function readTable(name, bytes, options = {}) {
  // A spreadsheet is a zip archive, whatever its name says; the older .xls is a compound document.
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const isXls = bytes[0] === 0xd0 && bytes[1] === 0xcf;
  if (isXls) throw new UnreadableFile("xls");
  /** @type {Omit<Table, "name" | "head" | "width">} */
  const read = isZip ? await readSheet(bytes, options.sheet) : { kind: "csv", ...readCsv(bytes, readingOf(options)) };
  const first = read.rows.findIndex((row) => row.some((cell) => cell.trim()));
  if (first < 0) throw new UnreadableFile("empty");
  const width = read.rows.reduce((most, row) => Math.max(most, row.length), 0);
  return { ...read, name, head: options.header === false ? -1 : first, width };
}

/** @param {ReadOptions} options */
function readingOf({ encoding, delimiter }) {
  return {
    ...(encoding && { encoding }),
    ...(delimiter && { delimiter }),
    languages: globalThis.navigator?.languages ?? [],
  };
}

/**
 * The file again, with some cells changed and columns added at its end.
 * @param {Table} table
 * @param {Uint8Array} bytes the original file
 * @param {Map<number, Map<number, string>>} changes row, column, text
 * @param {{ name: string, cells: Map<number, string> }[]} added
 * @returns {Promise<{ name: string, type: string, data: BlobPart }>}
 */
export async function writeTable(table, bytes, changes, added) {
  const name = table.name.replace(/(\.[^.]+)?$/, `-cleaned.${table.kind}`);
  const cells = (/** @type {number} */ row) => {
    const found = new Map(changes.get(row));
    added.forEach((column, at) => {
      const text = row === table.head ? column.name : column.cells.get(row);
      if (text) found.set(table.width + at, text);
    });
    return found;
  };
  if (table.kind === "xlsx") {
    const data = await writeSheet(bytes, /** @type {string} */ (table.sheet), table.rows.length, cells);
    return { name, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", data };
  }
  const rows = table.rows.map((row, at) => {
    const changed = cells(at);
    // An empty line stays one.
    if (!changed.size && !row.some((cell) => cell)) return row;
    const width = added.length ? table.width + added.length : Math.max(row.length, ...[...changed.keys()].map((c) => c + 1));
    return Array.from({ length: width }, (_, column) => changed.get(column) ?? row[column] ?? "");
  });
  const style = table.style ?? { delimiter: ",", newline: "\r\n" };
  return { name, type: "text/csv;charset=utf-8", data: writeCsv(rows, style) };
}

/** @type {Promise<any> | undefined} */
let sheetjs;

// A classic script that sets a global, so that the Content-Security-Policy needs nothing beyond 'self'.
function loadSheetJs() {
  sheetjs ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("../vendor/xlsx.mini.min.js", import.meta.url).href;
    script.onload = () => resolve(/** @type {any} */ (globalThis).XLSX);
    script.onerror = () => {
      sheetjs = undefined;
      reject(new UnreadableFile("library"));
    };
    document.head.append(script);
  });
  return sheetjs;
}

/** For the tests, which run outside a page. @param {any} library */
export function useSheetJs(library) {
  sheetjs = Promise.resolve(library);
}

// dense: a sheet as rows of cells; cellNF: each cell's number format, without which a date is written back as a number.
const READING = { type: "array", dense: true, cellNF: true };

/**
 * @param {Uint8Array} bytes
 * @param {string} [wanted] the sheet; by default the first with something in it
 * @returns {Promise<Omit<Table, "name" | "head" | "width">>}
 */
async function readSheet(bytes, wanted) {
  const xlsx = await loadSheetJs();
  let book;
  try {
    book = xlsx.read(bytes, READING);
  } catch {
    throw new UnreadableFile("damaged");
  }
  /** @type {string[]} */
  const sheets = book.SheetNames;
  const filled = (/** @type {string} */ name) => textOf(book.Sheets[name]).length > 0;
  const sheet = wanted ?? sheets.find(filled) ?? sheets[0];
  if (sheet === undefined) throw new UnreadableFile("empty");
  return { kind: "xlsx", rows: textOf(book.Sheets[sheet]), sheets, sheet };
}

/** @param {any} sheet @returns {string[][]} */
function textOf(sheet) {
  /** @type {any[][]} */
  const data = sheet?.["!data"] ?? [];
  // A formatted but empty column can reach to the sheet's last row.
  const rows = Array.from(data, (row) => {
    const cells = Array.from(row ?? [], cellText);
    while (cells.length && !cells[cells.length - 1]) cells.pop();
    return cells;
  });
  while (rows.length && !rows[rows.length - 1]?.length) rows.pop();
  return rows;
}

// A number without a format of its own is written out in full: as Excel shows it, a phone number of twelve digits is
// 4.21905E+11. One with a format keeps it, or the postcode 04001 loses its zero.
/** @param {any} cell */
function cellText(cell) {
  if (!cell || cell.v === undefined || cell.v === null || cell.t === "e") return "";
  if (cell.t === "n" && (!cell.z || cell.z === "General")) return String(cell.v);
  return String(cell.w ?? cell.v);
}

/**
 * The same workbook with the changed cells in it: the other sheets, the formulas and the numbers stay. Colours and
 * fonts don't, SheetJS doesn't read them.
 * @param {Uint8Array} bytes
 * @param {string} name
 * @param {number} length
 * @param {(row: number) => Map<number, string>} cells
 * @returns {Promise<ArrayBuffer>}
 */
async function writeSheet(bytes, name, length, cells) {
  const xlsx = await loadSheetJs();
  const book = xlsx.read(bytes, READING);
  const sheet = book.Sheets[name];
  /** @type {any[][]} */
  const data = sheet["!data"];
  const range = xlsx.utils.decode_range(sheet["!ref"]);
  for (let row = 0; row < length; row += 1) {
    for (const [column, text] of cells(row)) {
      const line = (data[row] ??= []);
      // As text, or Excel takes +421905123456 for a number and drops its plus.
      line[column] = { t: "s", v: text };
      range.e.c = Math.max(range.e.c, column);
      range.e.r = Math.max(range.e.r, row);
    }
  }
  // SheetJS reads an empty row as a hole and can't write one.
  for (let row = 0; row <= range.e.r; row += 1) data[row] ??= [];
  sheet["!ref"] = xlsx.utils.encode_range(range);
  return xlsx.write(book, { type: "array", bookType: "xlsx", compression: true });
}
