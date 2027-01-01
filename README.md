# formhint record cleaner

**[formhint.github.io/record-cleaner](https://formhint.github.io/record-cleaner/)**

A web page that cleans up a customer list. Give it a CSV or Excel file and it gives the file back with addresses, emails, phone numbers, IBANs and names corrected. Nothing to install: the page opens the file in your browser and has the values checked by the free [formhint API](https://formhint.com/docs/#correct), under your own key.

Nobody can ask a customer about a record from three years ago, so the page keeps three things apart:

| | In your file | In the new file |
| --- | --- | --- |
| Certain | `Friedrichstrasse 43`, `Berlin` | `Friedrichstraße 43`, `Berlin` |
| A guess | `Hlvaná 1`, `04001`, `Kosice` | `Hlvaná 1`, `040 01`, `Košice`, and the page asks whether you mean `Hlavná 1` |
| Wrong | `martin.horvath@example` | the same, and a note: not an email address |

A guess gets into the file only after you say yes, one by one or all at once. Three added columns hold the status, the guesses you left open and what is wrong. You can turn them off.

There is a sample with nine made-up customers on the page. It needs no key and sends nothing.

## What you need

A formhint API key **with no sites listed**. [Create an account](https://formhint.com/register/), then a key in the [dashboard](https://formhint.com/dashboard/), and leave its sites empty. It's free and has 50,000 requests a day.

Each value checked takes one request: the address, the email, the phone number, the IBAN, and the names with the company together. 12,500 records with an address, an email, a phone number and a name fit in a day. When the day's requests run out, the page waits and goes on by itself, or you close it and come back later.

## Where the data goes

- The page reads the file itself. Only the columns you pick are sent, over HTTPS to `api.formhint.com`, 100 records at a time. formhint neither stores nor logs them.
- The browser can't send anything anywhere else: the page's [Content-Security-Policy](index.html) allows connections to the API alone. There are no analytics, cookies or outside scripts.
- The file and the results are kept in your browser's IndexedDB so that you can carry on later. "Delete from this browser" removes them.
- The key lives in the page's memory and is gone when you close the tab.
- GitHub serves the page, so GitHub sees your IP address as it does on any page of theirs.

You remain responsible for your customers' data. formhint's [privacy policy](https://formhint.com/privacy/) says how the API handles what it's sent.

## Files

- **CSV** with commas, semicolons, tabs or vertical bars, in UTF-8, UTF-16, Windows-1250, 1251, 1252 or ISO 8859-2. The page guesses both and you can change them. The new file is always UTF-8.
- **Excel** `.xlsx`. Other sheets, formulas, numbers and dates stay. Colours and fonts are lost. For an old `.xls`, save it as `.xlsx` first.
- A file has one address per row. To clean a second one, such as the delivery address, run the new file through again and pick the other columns.

Some corrections to expect: phone numbers come back as `+421905123456`, a house number moves into its own column if the file has one, and a house the address data doesn't know is marked as wrong without being changed. Don't delete a customer because of such a mark, since a newly built house can be missing from the data.

## The code

Plain HTML, CSS and JavaScript modules. There is no build step: what is in this repository is what the browser gets.

| File | What it does |
| --- | --- |
| `js/table.js`, `js/csv.js` | Read a file into rows, write the new one |
| `js/columns.js`, `js/countries.js` | Guess what each column holds, read country names in 26 languages |
| `js/records.js`, `js/api.js`, `js/run.js` | Make records, call the API, wait for the quota |
| `js/merge.js` | Put the answers and your decisions back into the columns |
| `js/store.js` | Keep the unfinished file in the browser |
| `js/*-view.js`, `js/main.js` | The screens |
| `js/locales/` | English, Slovak and Czech texts |

```sh
npm install
npm start               # http://localhost:8080, against api.formhint.com
npm test                # unit tests
npx playwright install chromium && npm run test:e2e
npm run check           # types, from the JSDoc comments
```

To run your own copy, fork the repository and turn on GitHub Pages with GitHub Actions as its source, or put the files on any static hosting. To add a language, copy `js/locales/en.js`, add it to `js/i18n.js` and to the list in `index.html`.

The address index and the checks run on formhint's servers and aren't part of this repository.

## Licence

MIT, see [LICENSE](LICENSE). The page also carries [SheetJS Community Edition](https://sheetjs.com/) 0.20.3 (Apache 2.0, `vendor/`) for Excel files and the [Red Hat](https://github.com/RedHatOfficial/RedHatFont) typefaces (SIL Open Font License 1.1, `fonts/`).

Found a mistake? [Open an issue](https://github.com/formhint/record-cleaner/issues), without real customer data in it, or write to [info@formhint.com](mailto:info@formhint.com).
