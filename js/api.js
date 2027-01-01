// The one call this page makes: POST /api/correct, with the visitor's own key.

import { API } from "./config.js";

/** @typedef {"ok" | "fixed" | "suggested" | "problem" | "unchecked"} Status */
/** @typedef {{ street: string, number: string, postcode: string, city: string }} Address */
/**
 * @template T
 * @typedef {{ status: Status, value: T, suggestion: T | null, fixes: string[], reasons: string[] }} Correction
 */
/** @typedef {"first_name" | "last_name" | "name" | "company" | "email" | "phone" | "iban"} TextKind */
/** @typedef {{ id: number, address?: Correction<Address> } & Partial<Record<TextKind, Correction<string>>>} Answer */
/** @typedef {{ limit: number, left: number }} Quota */

export const BATCH_RECORDS = 100;
const TIMEOUT_MS = 90_000;

/**
 * why: key (401), sites (the key lists sites), blocked (the account), wait (429, for `seconds`), refused (the
 * request itself), server (5xx) or connection.
 */
export class ApiError extends Error {
  /**
   * @param {"key" | "sites" | "blocked" | "wait" | "refused" | "server" | "connection"} why
   * @param {string} [detail]
   * @param {{ seconds?: number, usedUp?: boolean }} [more] usedUp: the key has nothing left today
   */
  constructor(why, detail = "", { seconds = 0, usedUp = false } = {}) {
    super(detail || why);
    this.why = why;
    this.seconds = seconds;
    this.usedUp = usedUp;
  }
}

/**
 * @param {string} key
 * @param {import("./records.js").ApiRecord[]} records
 * @returns {Promise<{ answers: Answer[], quota: Quota | null }>}
 */
export async function correct(key, records) {
  let response;
  let body;
  try {
    response = await fetch(`${API}/api/correct`, {
      method: "POST",
      // In a header, so that the key stays out of any log of web addresses.
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ records }),
      credentials: "omit",
      referrerPolicy: "origin",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await response.json().catch(() => null);
  } catch (error) {
    throw new ApiError("connection", String(error));
  }
  const left = response.headers.get("X-Quota-Remaining");
  if (response.ok && Array.isArray(body?.data)) {
    const quota = left === null ? null : { limit: Number(response.headers.get("X-Quota-Limit")), left: Number(left) };
    return { answers: body.data, quota };
  }
  const detail = typeof body?.detail === "string" ? body.detail : "";
  if (response.status === 401) throw new ApiError("key", detail);
  if (response.status === 403) throw new ApiError(detail.includes("no sites") || detail.includes("this site") ? "sites" : "blocked", detail);
  if (response.status === 429) {
    const seconds = Math.max(1, Number(response.headers.get("Retry-After")) || 60);
    throw new ApiError("wait", detail, { seconds, usedUp: left === "0" });
  }
  throw new ApiError(response.ok || response.status >= 500 ? "server" : "refused", detail || `HTTP ${response.status}`);
}
