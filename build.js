const fs = require("node:fs");
const path = require("node:path");

const output = path.join(__dirname, "dist");
fs.mkdirSync(path.join(output, "vendor"), { recursive: true });
for (const file of ["index.html", "styles.css", "app.js"]) {
  fs.copyFileSync(path.join(__dirname, file), path.join(output, file));
}
for (const file of ["pdf.mjs", "pdf.worker.mjs"]) {
  fs.copyFileSync(path.join(__dirname, "node_modules", "pdfjs-dist", "build", file), path.join(output, "vendor", file));
}
console.log("Built static site in dist");
