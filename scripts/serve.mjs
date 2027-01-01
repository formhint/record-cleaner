// Serves the page on http://localhost:8080 for development:
//
//   npm start                                   # against api.formhint.com
//   npm start -- --api http://127.0.0.1:8000    # against a server of your own
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { API } from "../js/config.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TYPES = /** @type {Record<string, string>} */ ({
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
});

/** @param {{ api?: string, port?: number }} [options] @returns {Promise<import("node:http").Server>} */
export function serve({ api = API, port = 8080 } = {}) {
  const server = createServer(async (request, response) => {
    const path = normalize(new URL(request.url ?? "/", "http://localhost").pathname);
    const file = join(ROOT, path.endsWith("/") ? `${path}index.html` : path);
    try {
      let body = await readFile(file);
      // The two places that name the API: the policy and the setting.
      if (path === "/" || path === "/index.html" || path === "/js/config.js") body = Buffer.from(body.toString().replaceAll(API, api));
      response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const api = process.argv.includes("--api") ? process.argv[process.argv.indexOf("--api") + 1] : API;
  await serve({ api });
  console.log(`http://localhost:8080 (API: ${api})`);
}
