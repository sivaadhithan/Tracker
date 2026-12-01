// Serves the reference/ folder on http://127.0.0.1:8095 (this computer only)
// so the glass preview can be opened in a browser: node reference/serve-preview.js
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");
const DIR = __dirname, PORT = Number(process.env.PORT || 8095);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/glass-preview.html";
  const f = path.join(DIR, path.normalize(p));
  if (!f.startsWith(DIR + path.sep) || !TYPES[path.extname(f)]) { res.writeHead(404); return res.end("Not found"); }
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)], "Cache-Control": "no-store" }); res.end(buf);
  });
}).listen(PORT, "127.0.0.1", () => console.log(`Glass preview: http://127.0.0.1:${PORT}/`));
