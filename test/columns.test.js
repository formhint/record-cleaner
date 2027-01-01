import assert from "node:assert/strict";
import { test } from "node:test";
import { guessColumns } from "../js/columns.js";
import { readCountry } from "../js/countries.js";

/** @param {string} header @param {string[][]} [rows] the field of each column, "-" for none */
function guess(header, rows = []) {
  const names = header ? header.split("|") : [];
  const fields = Object.fromEntries(Object.entries(guessColumns(names, rows)).map(([field, column]) => [column, field]));
  return Array.from({ length: Math.max(names.length, rows[0]?.length ?? 0) }, (_, column) => fields[column] ?? "-").join(" ");
}

test("the columns of shops' and CRMs' exports", () => {
  assert.equal(guess("ID|First name|Last name|Address 1|City|ZIP|Country|Email|Phone"), "- first_name last_name street city postcode cc email phone");
  assert.equal(guess("billing_first_name|billing_address_1|billing_postcode|billing_city|billing_country"), "first_name street postcode city cc");
  assert.equal(guess("customerEmail|phoneNumber|houseNumber|street"), "email phone number street");
  assert.equal(guess("Meno a priezvisko|Ulica a číslo domu|PSČ|Mesto|Krajina|Telefónne číslo"), "name street postcode city cc phone");
  assert.equal(guess("Jméno|Příjmení|Ulice|Číslo popisné|Obec|PSČ|E-mail"), "first_name last_name street number city postcode email");
  assert.equal(guess("Vorname|Nachname|Firma|Straße|Hausnummer|PLZ|Ort"), "first_name last_name company street number postcode city");
  assert.equal(guess("Imię|Nazwisko|Ulica|Kod pocztowy|Miasto"), "first_name last_name street postcode city");
});

test("a number, a name or a title of something else is left alone", () => {
  assert.equal(guess("Order number|Product name|Title|Email"), "- - - email");
  assert.equal(guess("Číslo objednávky|Poznámka|Mesto"), "- - city");
});

test("a bare name beside a last name is the first one, else the whole", () => {
  assert.equal(guess("Meno|Priezvisko"), "first_name last_name");
  assert.equal(guess("Meno|Mesto"), "name city");
});

test("an email and an IBAN are known by their looks where nothing names them", () => {
  const rows = [["Ján", "jan@example.com", "SK08 0900 0000 0001 2312 3123"], ["Eva", "", "CZ6508000000192000145399"]]; // prettier-ignore
  assert.equal(guess("", rows), "- email iban");
});

test("a country by its code or its name", () => {
  for (const text of ["sk", "SVK", " Slovensko ", "Slovakia", "Slovenská republika", "Slowakei", "SZLOVÁKIA"]) assert.equal(readCountry(text), "sk", text);
  for (const text of ["CZ", "Česko", "ČR", "Czech Republic", "Česká republika", "Tschechien"]) assert.equal(readCountry(text), "cz", text);
  assert.deepEqual(["UK", "USA", "Nemecko", "Autriche", "El Salvador"].map(readCountry), ["gb", "us", "de", "at", "sv"]);
  assert.deepEqual(["", "  ", "Slovenksá", "??"].map(readCountry), ["", "", "", ""]);
});
