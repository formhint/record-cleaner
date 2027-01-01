// Which column holds what, told from the column names and, for an email or an IBAN, from what is in it.

import { fold } from "./countries.js";

/** What a record can have, under the names the API gives it. cc is the country. */
export const FIELDS = /** @type {const} */ ([
  "first_name", "last_name", "name", "company", "street", "number", "postcode", "city", "cc", "email", "phone", "iban",
]); // prettier-ignore
/** @typedef {typeof FIELDS[number]} Field */
/** The column of each field that has one. @typedef {Partial<Record<Field, number>>} Mapping */

// Folded (countries.fold). With "=" the column is called just that: "number" is a house's in a column of that name,
// and an order's in "order number".
/** @type {Record<Field, string>} */
const CALLED = {
  first_name:
    "first name, firstname, given name, forename, krstne meno, krestni jmeno, vorname, imie, prenom, keresztnev, utonev",
  last_name:
    "last name, lastname, surname, family name, priezvisko, prijmeni, nachname, familienname, nazwisko, =nom, nom de famille, vezeteknev, csaladnev, apellido, apellidos, cognome",
  name: "full name, fullname, customer name, contact name, recipient, cele meno, meno a priezvisko, meno zakaznika, jmeno a prijmeni, jmeno zakaznika, cele jmeno, imie i nazwisko, vor und nachname, nom complet, nombre completo, nombre y apellidos, teljes nev, =name, =meno, =jmeno, =nev, =nombre, =nome, =kunde, =zakaznik, =customer",
  company:
    "company, company name, organisation, organization, business name, firma, nazov firmy, nazev firmy, obchodne meno, spolocnost, spolecnost, unternehmen, nazwa firmy, ceg, cegnev, entreprise, societe, raison sociale, empresa, azienda, ragione sociale",
  street:
    "street, street address, address 1, address1, address line 1, street and number, ulica, ulica a cislo, ulica a cislo domu, ulice, ulice a cislo, ulice a cp, strasse, strasse und hausnummer, strasse hausnummer, strasse nr, ulica i numer, utca, utca hazszam, rue, calle, via, indirizzo, direccion, =adresa, =address, =adresse, =adres, =cim, =dorucovacia adresa, =dodaci adresa, billing address 1, shipping address 1",
  number:
    "house number, house no, street number, building number, housenumber, cislo domu, cislo popisne, popisne cislo, supisne cislo, orientacne cislo, hausnummer, hausnr, numer domu, nr domu, hazszam, numero de rue, numero civico, civico, =number, =no, =cislo, =nr, =numer, =numero, =cp",
  postcode:
    "postcode, post code, postal code, postalcode, zip, zip code, zipcode, psc, postove smerovacie cislo, smerovacie cislo, plz, postleitzahl, kod pocztowy, iranyitoszam, irsz, code postal, codigo postal, cap",
  city: "city, town, mesto, obec, obec mesto, mesto obec, stadt, ort, wohnort, miasto, miejscowosc, varos, telepules, helyseg, ville, ciudad, localidad, citta, comune",
  cc: "country, country code, krajina, stat, zeme, land, kraj, panstwo, orszag, pays, pais, paese, nazione, =cc, =iso",
  email: "email, e mail, mail, email address, e mail address, e mailova adresa, emailova adresa, courriel, correo",
  phone:
    "phone, phone number, telephone, telefon, telefonne cislo, telefonni cislo, telefonszam, mobile, mobile number, mobil, mobilny telefon, mobilne cislo, cell, cell phone, tel, tel cislo, handy, numer telefonu, telefono, telephone number, gsm",
  iban: "iban, bank account, cislo uctu, bankovy ucet, bankovni ucet, kontonummer, numer konta, bankszamlaszam",
};

/** @type {{ field: Field, phrase: string, words: number, alone: boolean }[]} */
const PHRASES = Object.entries(CALLED).flatMap(([field, list]) =>
  list.split(", ").map((entry) => {
    const phrase = entry.replace("=", "");
    return {
      field: /** @type {Field} */ (field),
      phrase,
      words: phrase.split(" ").length,
      alone: entry.startsWith("="),
    };
  }),
);

/**
 * The field a column name speaks of, and how surely: the longest phrase in it decides, then whether the name is
 * that phrase, starts or ends with it, or only has it somewhere.
 * @param {string} header
 * @returns {{ field: Field, score: number } | null}
 */
function spokenOf(header) {
  // billingPostcode, billing_postcode
  const name = fold(header.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2"));
  /** @type {{ field: Field, score: number } | null} */
  let best = null;
  for (const { field, phrase, words, alone } of PHRASES) {
    const exact = name === phrase;
    if (!exact && (alone || !` ${name} `.includes(` ${phrase} `))) continue;
    const place = exact ? 3 : name.startsWith(`${phrase} `) || name.endsWith(` ${phrase}`) ? 2 : 1;
    const score = words * 10 + place;
    if (!best || score > best.score) best = { field, score };
  }
  return best;
}

const LOOKS = /** @type {const} */ ([
  ["email", /^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/],
  ["iban", /^\s*[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}\s?[A-Z0-9]{0,4}\s*$/],
]);
const LOOKED_AT = 50;

/**
 * @param {readonly string[]} header the column names; [] where the file has none
 * @param {readonly (readonly string[])[]} rows some of the records
 * @returns {Mapping}
 */
export function guessColumns(header, rows) {
  /** @type {Mapping} */
  const mapping = {};
  const spoken = header.map(spokenOf);
  for (const field of FIELDS) {
    let best = -1;
    spoken.forEach((found, column) => {
      if (found?.field === field && found.score > (spoken[best]?.score ?? 0)) best = column;
    });
    if (best >= 0) mapping[field] = best;
  }
  // "Meno" and "Priezvisko": beside a last name, a bare "name" is the first one.
  if (mapping.name !== undefined && mapping.last_name !== undefined && mapping.first_name === undefined) {
    mapping.first_name = mapping.name;
    delete mapping.name;
  }
  const width = rows.reduce((most, row) => Math.max(most, row.length), header.length);
  for (const [field, looks] of LOOKS) {
    if (mapping[field] !== undefined) continue;
    for (let column = 0; column < width; column += 1) {
      if (Object.values(mapping).includes(column)) continue;
      const cells = rows.slice(0, LOOKED_AT).map((row) => row[column] ?? "").filter((cell) => cell.trim());
      if (cells.length && cells.filter((cell) => looks.test(cell)).length > cells.length / 2) {
        mapping[field] = column;
        break;
      }
    }
  }
  return mapping;
}
