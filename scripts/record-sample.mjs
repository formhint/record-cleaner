// Asks the API about scripts/sample.csv and writes what it answers into js/sample.js, which the page shows to
// somebody without a key:
//
//   FORMHINT_API_KEY=pk_… node scripts/record-sample.mjs [https://api.formhint.com]
import { readFile, writeFile } from "node:fs/promises";
import { guessColumns } from "../js/columns.js";
import { API } from "../js/config.js";
import { batchFrom } from "../js/run.js";
import { readTable } from "../js/table.js";

const key = process.env.FORMHINT_API_KEY;
if (!key) throw new Error("FORMHINT_API_KEY is missing: a key with no sites");
const csv = await readFile(new URL("sample.csv", import.meta.url), "utf8");
const table = await readTable("sample.csv", new TextEncoder().encode(csv));
const { records } = batchFrom(table, { mapping: guessColumns(table.rows[0] ?? [], table.rows.slice(1)), country: "" }, 1);
const response = await fetch(`${process.argv[2] ?? API}/api/correct`, {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({ records }),
});
if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
const { data } = await response.json();
const today = new Date().toISOString().slice(0, 10);
await writeFile(
  new URL("../js/sample.js", import.meta.url),
  `// Made-up customers and what formhint answered about them on ${today}. Written by scripts/record-sample.mjs.

export const SAMPLE_CSV = ${JSON.stringify(csv)};

/** @type {import("./api.js").Answer[]} */
export const SAMPLE_ANSWERS = ${JSON.stringify(data, null, 2)};
`,
);
console.log(`js/sample.js: ${data.length} records`);
