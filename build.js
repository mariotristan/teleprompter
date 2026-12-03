const fs = require("node:fs");
const path = require("node:path");

const output = path.join(__dirname, "dist");
fs.mkdirSync(path.join(output, "vendor"), { recursive: true });
for (const file of ["index.html", "styles.css", "theme.js", "timer.js", "backup.js", "app.js"]) {
  fs.copyFileSync(path.join(__dirname, file), path.join(output, file));
}
for (const file of ["pdf.mjs", "pdf.worker.mjs"]) {
  fs.copyFileSync(path.join(__dirname, "node_modules", "pdfjs-dist", "build", file), path.join(output, "vendor", file));
}
fs.copyFileSync(path.join(__dirname, "node_modules", "mammoth", "mammoth.browser.min.js"), path.join(output, "vendor", "mammoth.browser.min.js"));
console.log("Built static site in dist");
