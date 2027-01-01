// Reading and writing CSV, in any of the encodings and with any of the separators spreadsheets save it in.

/** @typedef {{ delimiter: string, encoding: string, newline: string }} CsvStyle */

const DELIMITERS = [",", ";", "\t", "|"];
// Enough of a file to tell its separator from.
const SAMPLE_CHARS = 64 * 1024;
const SAMPLE_ROWS = 30;
// The languages whose Windows saves a CSV as Windows-1250; the others' as Windows-1252.
const CENTRAL_EUROPE = new Set(["sk", "cs", "pl", "hu", "sl", "hr", "bs", "ro", "sq"]);

export const ENCODINGS = ["utf-8", "windows-1250", "windows-1252", "iso-8859-2", "windows-1251", "utf-16le", "utf-16be"];

/**
 * @param {Uint8Array} bytes
 * @param {readonly string[]} languages the browser's, to choose between the Windows code pages
 * @returns {string}
 */
export function guessEncoding(bytes, languages = []) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return "utf-8";
  } catch {
    return CENTRAL_EUROPE.has((languages[0] ?? "").slice(0, 2).toLowerCase()) ? "windows-1250" : "windows-1252";
  }
}

/**
 * @param {Uint8Array} bytes
 * @param {{ encoding?: string, delimiter?: string, languages?: readonly string[] }} [options]
 * @returns {{ rows: string[][], style: CsvStyle }}
 */
export function readCsv(bytes, options = {}) {
  const encoding = options.encoding ?? guessEncoding(bytes, options.languages);
  // The decoder takes a byte order mark away.
  let text = new TextDecoder(encoding).decode(bytes);
  // Excel's own first line, which names the separator.
  const named = /^"?sep=(.)"?\r?\n/i.exec(text);
  if (named) text = text.slice(named[0].length);
  const delimiter = options.delimiter ?? named?.[1] ?? guessDelimiter(text);
  const newline = /\r\n/.test(text.slice(0, SAMPLE_CHARS)) ? "\r\n" : "\n";
  return { rows: parseCsv(text, delimiter), style: { delimiter, encoding, newline } };
}

/** The separator that cuts the first rows into the same number of cells, and into the most of them. */
/** @param {string} text */
export function guessDelimiter(text) {
  const sample = text.slice(0, SAMPLE_CHARS);
  let best = ",";
  let bestShare = 0;
  let bestWidth = 1;
  for (const delimiter of DELIMITERS) {
    const widths = parseCsv(sample, delimiter, SAMPLE_ROWS)
      .filter((row) => row.some((cell) => cell.trim()))
      .map((row) => row.length);
    /** @type {Map<number, number>} */
    const counts = new Map();
    for (const width of widths) counts.set(width, (counts.get(width) ?? 0) + 1);
    const [width, count] = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? [1, 0];
    const share = count / widths.length;
    if (width > 1 && (share > bestShare || (share === bestShare && width > bestWidth))) {
      [best, bestShare, bestWidth] = [delimiter, share, width];
    }
  }
  return best;
}

/**
 * @param {string} text
 * @param {string} delimiter
 * @param {number} [most] stop after this many rows
 * @returns {string[][]}
 */
export function parseCsv(text, delimiter, most = Infinity) {
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let at = 0;
  while (at < text.length && rows.length < most) {
    let cell = "";
    if (text[at] === '"') {
      // Up to the closing quote; two quotes inside stand for one.
      at += 1;
      for (;;) {
        const end = text.indexOf('"', at);
        if (end < 0) {
          cell += text.slice(at);
          at = text.length;
          break;
        }
        cell += text.slice(at, end);
        at = end + 1;
        if (text[at] !== '"') break;
        cell += '"';
        at += 1;
      }
    }
    // The rest of the cell: all of it where it isn't quoted.
    const start = at;
    while (at < text.length && text[at] !== delimiter && text[at] !== "\n" && text[at] !== "\r") at += 1;
    row.push(cell + text.slice(start, at));
    if (text[at] === delimiter) {
      at += 1;
      // The file ends with an empty cell.
      if (at === text.length) row.push("");
      else continue;
    }
    rows.push(row);
    row = [];
    if (text[at] === "\r") at += 1;
    if (text[at] === "\n") at += 1;
  }
  return rows;
}

/**
 * UTF-8 with a byte order mark, without which Excel takes the accents for another encoding.
 * @param {string[][]} rows
 * @param {Pick<CsvStyle, "delimiter" | "newline">} style
 */
export function writeCsv(rows, { delimiter, newline }) {
  const quoted = new RegExp(`["\\r\\n${delimiter === "\t" ? "\\t" : `\\${delimiter}`}]|^\\s|\\s$`);
  const line = (/** @type {string[]} */ row) =>
    row.map((cell) => (quoted.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell)).join(delimiter);
  return `\uFEFF${rows.map((row) => line(row) + newline).join("")}`;
}
