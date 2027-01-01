// The page in a real browser. The API is played by the test, from the answers recorded in js/sample.js.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { API } from "../../js/config.js";
import { SAMPLE_ANSWERS } from "../../js/sample.js";
import { serve } from "../../scripts/serve.mjs";

/** @type {import("playwright").Browser} */
let browser;
/** @type {import("node:http").Server} */
let server;
let url = "";
before(async () => {
  [browser, server] = await Promise.all([chromium.launch(), serve({ port: 0 })]);
  const address = server.address();
  url = `http://127.0.0.1:${typeof address === "object" ? address?.port : ""}/`;
});
after(async () => {
  await browser.close();
  server.close();
});

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Expose-Headers": "X-Quota-Limit, X-Quota-Remaining, Retry-After" };
/** @typedef {{ status?: number, json: unknown, headers?: Record<string, string> }} Reply */

/**
 * @param {(records: any[]) => Reply} api
 * @param {string} [locale]
 */
async function visit(api, locale = "en-US") {
  const context = await browser.newContext({ locale });
  const page = await context.newPage();
  /** @type {{ key: string | undefined, records: any[] }[]} */
  const calls = [];
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  // A refusal by the Content-Security-Policy is told there.
  page.on("console", (message) => message.type() === "error" && !message.text().includes("Failed to load resource") && errors.push(message.text()));
  await context.route(`${API}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 200, headers: CORS });
    const { records } = request.postDataJSON();
    calls.push({ key: request.headers()["authorization"], records });
    const { headers, ...reply } = api(records);
    await route.fulfill({ ...reply, headers: { ...CORS, ...headers } });
  });
  await page.goto(url);
  return { context, page, calls, errors };
}

const fine = (/** @type {any[]} */ records) => ({
  json: { data: records.map(({ id, email }) => ({ id, ...(email && { email: { status: "ok", value: email, suggestion: null, fixes: [], reasons: [] } }) })) },
  headers: { "X-Quota-Limit": "50000", "X-Quota-Remaining": "49000" },
});
const csv = (/** @type {string} */ text, name = "list.csv") => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
const text = async (/** @type {import("playwright").Download} */ download) => readFile(await download.path(), "utf8");

test("the sample: every guess waits, and only what is confirmed goes into the file", async () => {
  const { context, page, calls, errors } = await visit(fine);
  await page.getByRole("button", { name: "Try it with 9" }).click();
  await page.getByRole("button", { name: "Show the result" }).click();
  await page.getByRole("heading", { name: "All checked" }).waitFor();
  const row = page.getByRole("row").filter({ hasText: "Hlvaná 1, 04001 Kosice" });
  await row.getByRole("button", { name: /^Use the guess/ }).click();
  assert.equal(await row.getByRole("button", { name: /^Use the guess/ }).getAttribute("aria-pressed"), "true");
  assert.match((await page.getByRole("tab", { name: /Decided/ }).textContent()) ?? "", /1$/);
  await page.getByRole("row").filter({ hasText: "Pert" }).getByRole("button", { name: /^Keep/ }).click();

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download the new file" }).click()]);
  assert.equal(download.suggestedFilename(), "customers-cleaned.csv");
  const lines = (await text(download)).split("\n");
  assert.equal(lines[1], "1001,Jana,Kováčová,Hlavná 1,Košice,040 01,Slovakia,jana.kovacova@gmial.com,+421905123456,to confirm,Email: jana.kovacova@gmail.com,Email: a throwaway mailbox");
  assert.match(lines[2] ?? "", /^1002,Pert,Novák,Vinohradská 12,Praha,120 00,.*,corrected,,$/);
  assert.deepEqual([calls.length, errors], [0, []]);
  await context.close();
});

test("all guesses at once, and back", async () => {
  const { context, page, errors } = await visit(fine);
  await page.getByRole("button", { name: "Try it with 9" }).click();
  await page.getByRole("button", { name: "Show the result" }).click();
  await page.getByRole("combobox", { name: "Show" }).selectOption("address");
  await page.getByRole("button", { name: "Use all 2 guesses" }).click();
  await page.getByText("2 guesses used.").waitFor();
  assert.equal(await page.locator('.review [data-use="true"][aria-pressed="true"]').count(), 2);
  await page.getByRole("button", { name: "Undo" }).click();
  assert.equal(await page.locator('.review [aria-pressed="true"]').count(), 0);
  assert.match((await page.getByRole("tab", { name: /To confirm/ }).textContent()) ?? "", /2$/);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a file of one's own: only the picked columns leave, and a cell with HTML is shown, not run", async () => {
  // The country of the browser, en-US, is the one set for all.
  const { context, page, calls, errors } = await visit((records) => ({
    ...fine(records),
    json: { data: records.map(({ id, last_name }) => ({ id, last_name: { status: "problem", value: last_name, suggestion: null, fixes: [], reasons: ["digits"] } })) },
  }));
  const evil = "<img src=x onerror=alert(1)>";
  await page.setInputFiles("#file", csv(`Surname,Secret note\n${evil},do not send\nNovák,nor this\n`));
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByText("Paste your API key first.").waitFor();
  await page.getByLabel("Your formhint API key").fill("pk_test");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("heading", { name: "All checked" }).waitFor();
  assert.deepEqual(calls, [{ key: "Bearer pk_test", records: [{ id: 1, last_name: evil, cc: "us" }, { id: 2, last_name: "Novák", cc: "us" }] }]); // prettier-ignore
  await page.getByRole("tab", { name: /Wrong/ }).click();
  await page.getByRole("cell", { name: evil }).first().waitFor();
  assert.equal(await page.locator("#results img").count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a used-up day stops the run, and after closing the tab it goes on from there", async () => {
  let spent = false;
  const { context, page, calls, errors } = await visit((records) => {
    if (calls.length === 2 && !spent) {
      spent = true;
      return { status: 429, json: { detail: "daily quota used up" }, headers: { "Retry-After": "7200", "X-Quota-Remaining": "0" } };
    }
    return fine(records);
  });
  const rows = Array.from({ length: 230 }, (_, n) => `a${n}@example.com`);
  await page.setInputFiles("#file", csv(`Email\n${rows.join("\n")}\n`));
  await page.getByLabel("Your formhint API key").fill("pk_test");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByText("Today's requests are used up.").waitFor();
  await page.getByText("100 of 230 records checked").waitFor();

  await page.reload();
  await page.getByText("100 of 230 records are checked.").waitFor();
  await page.getByRole("button", { name: "Carry on" }).click();
  await page.getByRole("heading", { name: "Paused" }).waitFor();
  // The key wasn't kept.
  await page.getByLabel("Your formhint API key").fill("pk_test");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: "All checked" }).waitFor();
  const asked = calls.filter((_, at) => at !== 1).flatMap(({ records }) => records.map(({ id }) => id));
  assert.deepEqual([asked.length, new Set(asked).size], [230, 230]);

  await page.getByRole("button", { name: "Delete from this browser" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("heading", { name: "Clean up your customer list" }).waitFor();
  await page.reload();
  await page.waitForLoadState("networkidle");
  assert.equal(await page.locator("#resume").isVisible(), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test("a key for websites is told apart, and another one goes on", async () => {
  const { context, page, calls } = await visit((records) =>
    calls.length === 1 ? { status: 403, json: { detail: "this call needs an API key with no sites, kept on your server" } } : fine(records));
  await page.setInputFiles("#file", csv("Email\na@example.com\n"));
  await page.getByLabel("Your formhint API key").fill("pk_site");
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByText("This key is for websites").waitFor();
  await page.getByLabel("Your formhint API key").fill("pk_server");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: "All checked" }).waitFor();
  assert.deepEqual(calls.map(({ key }) => key), ["Bearer pk_site", "Bearer pk_server"]);
  await context.close();
});

test("the browser's language, its code page for a CSV, and a change of both", async () => {
  const { context, page, errors } = await visit(fine, "sk-SK");
  await page.getByRole("heading", { name: "Upracte si zoznam zákazníkov" }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Dokumentácia API" }).getAttribute("href"), "https://formhint.com/sk/docs/#correct");
  const kosice = Buffer.from([0x4d, 0x65, 0x73, 0x74, 0x6f, 0x0a, 0x4b, 0x6f, 0x9a, 0x69, 0x63, 0x65, 0x0a]);
  await page.setInputFiles("#file", { name: "zoznam.csv", mimeType: "text/csv", buffer: kosice });
  await page.getByRole("cell", { name: "Košice" }).waitFor();
  await page.getByLabel("Kódovanie").selectOption("iso-8859-2");
  await page.getByRole("cell", { name: "Košice" }).waitFor({ state: "detached" });
  await page.getByLabel("Jazyk").selectOption("cs");
  await page.getByRole("heading", { name: "Co je ve kterém sloupci?" }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test("an Excel workbook goes in and comes out", async () => {
  const { context, page, errors } = await visit((records) => ({ ...fine(records), json: { data: records.map(({ id }, at) => ({ ...SAMPLE_ANSWERS[at], id })) } }));
  const book = await readFile(new URL("sample.xlsx", import.meta.url));
  await page.setInputFiles("#file", { name: "sample.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: book });
  await page.getByLabel("Your formhint API key").fill("pk_test");
  await page.getByRole("button", { name: "Start" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download the new file" }).click()]);
  assert.equal(download.suggestedFilename(), "sample-cleaned.xlsx");
  await page.getByRole("button", { name: "Clean another file" }).click();
  await page.setInputFiles("#file", await download.path().then(async (path) => ({ name: "again.xlsx", mimeType: "", buffer: await readFile(path) })));
  await page.getByRole("cell", { name: "Vinohradská 12" }).waitFor();
  await page.getByRole("columnheader", { name: "formhint status" }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});
