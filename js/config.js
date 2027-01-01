// Where the records go. index.html names the same address in its Content-Security-Policy, so the page can't send
// anything anywhere else; scripts/serve.mjs changes both for a server of your own.
export const API = "https://api.formhint.com";

// formhint's free plan: requests per key and day. Only the estimate before a start uses it; afterwards the page
// goes by what the API says is left.
export const DAILY_LIMIT = 50_000;

export const SITE = "https://formhint.com";
