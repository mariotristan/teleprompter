const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT || 4173);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8" };
http.createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname); }
  catch { response.writeHead(400).end("Bad request"); return; }
  const allowed = ["/", "/index.html", "/styles.css", "/theme.js", "/timer.js", "/backup.js", "/app.js", "/vendor/pdf.mjs", "/vendor/pdf.worker.mjs", "/vendor/mammoth.browser.min.js"];
  if (!allowed.includes(pathname)) { response.writeHead(404).end("Not found"); return; }
  const localPath = pathname === "/vendor/mammoth.browser.min.js" ? "/node_modules/mammoth/mammoth.browser.min.js" : pathname.startsWith("/vendor/") ? pathname.replace("/vendor/", "/node_modules/pdfjs-dist/build/") : pathname;
  const file = path.join(root, pathname === "/" ? "index.html" : localPath);
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404).end("Not found"); return; }
    response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    response.end(data);
  });
}).listen(port, "127.0.0.1", () => console.log(`On Cue is running at http://127.0.0.1:${port}`));
