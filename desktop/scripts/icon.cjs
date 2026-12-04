"use strict";
// Renders the app icon: build/icon.svg → build/icon.png (1024×1024, transparent corners) with
// Playwright's Chromium. electron-builder turns the PNG into .ico / .icns; the Linux window uses it
// directly. Run after editing the SVG: node desktop/scripts/icon.cjs
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, requirePlaywright } = require("./shared.cjs");

const SVG = path.join(ROOT, "build", "icon.svg");
const PNG = path.join(ROOT, "build", "icon.png");
const SIZE = 1024;

async function main() {
  const { chromium } = requirePlaywright();
  const svg = fs.readFileSync(SVG, "utf8");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
    await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.locator("svg").first().screenshot({ path: PNG, omitBackground: true });
  } finally {
    await browser.close();
  }
  console.log(`Wrote ${path.relative(ROOT, PNG)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
