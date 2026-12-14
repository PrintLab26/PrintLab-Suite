// Local, synthetic print-layout regression. Set PRINTLAB_PLAYWRIGHT_PATH to the bundled Playwright package.
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PRINTLAB_PLAYWRIGHT_PATH);
const { PNG } = require("pngjs");
const jsQR = require("jsqr");
const css = await readFile("src/app/styles/global.css", "utf8");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 2 });
  await page.route("**/*", route => { if (route.request().url().startsWith("http://127.0.0.1:5174/")) return route.continue(); return route.abort(); });
  await page.goto("http://127.0.0.1:5174/");
  await page.setContent(`<style>${css}</style><main id="root"><div class="qr-label-sheet"><article class="substrate-card"><h3>MODTAG / RECEIVE</h3><p>TEST ONLY - Task 19 QR · 330 mm · Substrate</p><img id="receive"></article><article class="substrate-card"><h3>PLUK / PICK</h3><p>TEST ONLY - Task 19 QR · 330 mm · Substrate</p><img id="pick"></article></div></main>`);
  const ids = ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"];
  await page.evaluate(async (values) => {
    const { labelImage } = await import("http://127.0.0.1:5174/src/features/inventory/materialQrLabel.ts");
    document.querySelector("#receive").src = await labelImage(values[0], "MODTAG / RECEIVE", "TEST ONLY - Task 19 QR · 330 mm", "#12703d");
    document.querySelector("#pick").src = await labelImage(values[1], "PLUK / PICK", "TEST ONLY - Task 19 QR · 330 mm", "#b51c27");
    await Promise.all([...document.images].map(image => image.decode()));
  }, ids);
  await page.emulateMedia({ media: "print" });
  const layout = await page.locator(".qr-label-sheet").evaluate(el => {
    const sheet = el.getBoundingClientRect();
    return { width: sheet.width, height: sheet.height, children: [...el.children].map(card => {
      const box = card.getBoundingClientRect(); const image = card.querySelector("img").getBoundingClientRect();
      const desc = card.querySelector("p"); return { x:box.x, y:box.y, right:box.right, bottom:box.bottom, imageBottom:image.bottom, descOverflow:desc.scrollHeight > desc.clientHeight, clip:getComputedStyle(card.querySelector("img")).clipPath };
    }) };
  });
  assert.ok(Math.abs(layout.width - 100 * 96 / 25.4) < 1 && Math.abs(layout.height - 35 * 96 / 25.4) < 1);
  assert.equal(layout.children.length, 2);
  for (const card of layout.children) { assert.ok(card.y >= 3 * 96 / 25.4 - 0.1 && card.imageBottom <= card.bottom + 0.1 && !card.descOverflow && card.clip !== "none"); }
  assert.ok(layout.children[0].right <= layout.children[1].x);
  const screenshot = PNG.sync.read(await page.locator(".qr-label-sheet").screenshot());
  for (let half=0; half<2; half++) {
    const width=Math.floor(screenshot.width/2), height=screenshot.height;
    const pixels=new Uint8ClampedArray(width*height*4);
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) for(let c=0;c<4;c++) pixels[(y*width+x)*4+c]=screenshot.data[(y*screenshot.width+x+half*width)*4+c];
    assert.equal(jsQR(pixels,width,height)?.data,`printlab-material:v1:${ids[half]}`);
  }
  await page.pdf({ path: "tmp/task36-synthetic-label-100x35.pdf", preferCSSPageSize: true, printBackground: true });
  console.log("PASS: 100 x 35 mm combined label, separate bounds, readable sample name, both synthetic QR codes decoded");
} finally { await browser.close(); }
