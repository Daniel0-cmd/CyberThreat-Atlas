import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  // Sample the painted geography before marker glow obscures the underlying pixels.
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const arc = proto.arc;
    window.samples = [];
    proto.arc = function (x, y, r, ...args) {
      if (r === 15 && this.canvas.closest(".earth")) {
        const pt = new DOMPoint(x, y).matrixTransform(this.getTransform());
        const [red, green, blue, alpha] = this.getImageData(
          pt.x,
          pt.y,
          1,
          1,
        ).data;
        window.samples.push({ x, y, red, green, blue, alpha });
      }
      return arc.call(this, x, y, r, ...args);
    };
  });
  await page.route("**/api/public", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    const madrid = data.rows.find((r) => r.city === "Madrid");
    data.rows = [
      madrid,
      { ...madrid, id: 9999, lon: -24, city: "Ocean control" },
    ];
    await route.fulfill({ response, json: data });
  });
  await page.goto(process.env.APP_URL || "http://127.0.0.1:3000");
  await page.waitForFunction(() => window.samples.length >= 2);
  const box = await page.locator(".earth canvas").boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const dx of [45, 100, 60, 0, -40, -80, 0]) {
    const before = await page.evaluate(() => window.samples.length);
    await page.mouse.move(x + dx, y);
    await page.waitForFunction((n) => window.samples.length > n, before, {
      timeout: 4000,
    });
  }
  await page.mouse.up();
  await page.mouse.wheel(0, -510);
  await page.waitForTimeout(500);
  const samples = await page.evaluate(() => window.samples);
  assert(samples.length >= 18);
  for (let i = 0; i < samples.length; i += 2) {
    const [land, sea] = samples.slice(i, i + 2);
    assert(
      land.alpha === 255 && sea.alpha === 255 && land.green > sea.green + 12,
      JSON.stringify({ land, sea }),
    );
  }
  console.log(samples.length / 2, "aligned Madrid / Atlantic frames");
} finally {
  await browser.close();
}
