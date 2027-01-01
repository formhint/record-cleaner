// The table's rows as the API's records, and what checking them costs.

import { readCountry } from "./countries.js";

/** @typedef {import("./columns.js").Field} Field */
/** @typedef {import("./columns.js").Mapping} Mapping */
/** @typedef {{ id: number } & Partial<Record<Field, string>>} ApiRecord */
/** @typedef {{ mapping: Mapping, country: string }} Plan country: of the rows whose own cell names none */

// The longest text the API takes in each field (formhint.com/docs/#correct); one that is longer would have the whole
// batch refused.
/** @type {Record<Exclude<Field, "cc">, number>} */
const LONGEST = {
  street: 120, number: 16, postcode: 16, city: 120, email: 320, phone: 64, iban: 64,
  name: 200, first_name: 200, last_name: 200, company: 200,
}; // prettier-ignore

/**
 * @param {readonly string[]} row
 * @param {number} id the row's index in the file; the answer comes back with it
 * @param {Plan} plan
 * @returns {ApiRecord}
 */
export function recordOf(row, id, { mapping, country }) {
  /** @type {ApiRecord} */
  const record = { id };
  for (const [field, longest] of /** @type {[Exclude<Field, "cc">, number][]} */ (Object.entries(LONGEST))) {
    const column = mapping[field];
    const text = column === undefined ? "" : (row[column] ?? "");
    // As it is in the file, stray spaces and all: the API reports them.
    if (text.trim() && text.length <= longest) record[field] = text;
  }
  const cell = mapping.cc === undefined ? "" : (row[mapping.cc] ?? "");
  const cc = cell.trim() ? readCountry(cell) : country;
  if (cc) record.cc = cc;
  return record;
}

/** The requests of the daily quota a record takes: one for each value checked, the names and the company together. */
/** @param {ApiRecord} record */
export function costOf(record) {
  const names = record.name ?? record.first_name ?? record.last_name ?? record.company;
  return [record.cc && record.city, record.email, record.phone, record.iban, names].filter(Boolean).length;
}

/** Whether there is anything in it to send. @param {ApiRecord} record */
export function isEmpty({ id: _id, cc: _cc, ...values }) {
  return Object.keys(values).length === 0;
}

/**
 * What a run over the table takes, and what its country column says.
 * @param {import("./table.js").Table} table
 * @param {Plan} plan
 */
export function estimate(table, plan) {
  let records = 0;
  let requests = 0;
  // Rows whose address nobody can check: nothing tells the country, or the cell that should can't be read.
  let withoutCountry = 0;
  /** @type {Map<string, number>} */
  const unread = new Map();
  /** @type {Map<string, number>} */
  const countries = new Map();
  for (let at = table.head + 1; at < table.rows.length; at += 1) {
    const row = table.rows[at] ?? [];
    const record = recordOf(row, at, plan);
    if (isEmpty(record)) continue;
    records += 1;
    requests += costOf(record);
    if (record.cc) countries.set(record.cc, (countries.get(record.cc) ?? 0) + 1);
    else if (record.city) {
      const cell = plan.mapping.cc === undefined ? "" : (row[plan.mapping.cc] ?? "").trim();
      if (cell) unread.set(cell, (unread.get(cell) ?? 0) + 1);
      else withoutCountry += 1;
    }
  }
  const most = (/** @type {Map<string, number>} */ counts) => [...counts].sort((a, b) => b[1] - a[1]);
  return { records, requests, withoutCountry, countries: most(countries), unread: most(unread) };
}
