"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("./app.js"), "utf8");
const extractor = source.slice(source.indexOf("async function extractPdf("), source.indexOf('$("script-file").addEventListener'));

function extract(pages) {
  const pdfjs = {
    GlobalWorkerOptions: {},
    getDocument: () => ({
      promise: Promise.resolve({
        numPages: pages.length,
        getPage: async number => ({ getTextContent: async () => ({ items: pages[number - 1] }), cleanup() {} }),
        destroy: async () => {}
      })
    })
  };
  const code = extractor.replace('import("./vendor/pdf.mjs")', "loadPdfjs()");
  assert.notEqual(code, extractor);
  const context = vm.createContext({ URL, location: { href: "http://127.0.0.1:4173/" }, loadPdfjs: async () => pdfjs });
  vm.runInContext(code, context);
  return context.extractPdf({ arrayBuffer: async () => new ArrayBuffer(0) });
}

const item = (str, hasEOL = false) => ({ str, hasEOL });

test("PDF import keeps the spacing pdf.js reports around formatted words", async () => {
  const text = await extract([[item("Let's start with what"), item(" "), item("matters"), item(" "), item("most."), item("", true), item("Thank you.")]]);
  assert.equal(text, "Let's start with what matters most.\nThank you.");
});

test("PDF import does not split a word whose formatting changes", async () => {
  const text = await extract([[item("Wel"), item("come back", true), item("Good morning")]]);
  assert.equal(text, "Welcome back\nGood morning");
});

test("PDF import keeps line breaks and separates pages", async () => {
  const text = await extract([[item("First line", true), item("Second line"), item("", true)], [item("Next page")]]);
  assert.equal(text, "First line\nSecond line\n\nNext page");
});
