import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 940 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e);
      console.log(e);
    });
    await page.goto(process.env.APP_URL || "http://127.0.0.1:3000");
    await page.waitForSelector("canvas");
    await page.waitForTimeout(800);
    if (process.env.CAPTURE)
      await page.screenshot({ path: "/tmp/atlas" + width + ".png" });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const click = (s) => page.locator(s).first().click();
    const marker = () =>
      page.locator(".beacon").evaluate((el) => {
        const rect = el.parentElement.getBoundingClientRect();
        return [
          rect.x + parseFloat(el.style.left),
          rect.y + parseFloat(el.style.top),
        ];
      });
    const [x, y] = await marker();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 35, y + 46, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(
      ([x, y]) => {
        const el = document.querySelector(".beacon");
        const rect = el.parentElement.getBoundingClientRect();
        return (
          Math.hypot(
            rect.x + parseFloat(el.style.left) - x,
            rect.y + parseFloat(el.style.top) - y,
          ) < 2
        );
      },
      [x - 35, y + 46],
    );
    await page.mouse.wheel(0, -920);
    await page.waitForTimeout(600);
    const [xx, yy] = await marker();
    assert(
      Math.hypot(xx - x + 35, yy - y - 46) < 2,
      "marker must follow pointer through zoom",
    );
    await page.mouse.click(xx, yy);
    await page.getByText("Selected reports").waitFor();
    await page.keyboard.press("Escape");
    await click(".feed .entry");
    await page.getByText("Report inaccuracy").waitFor();
    await page.keyboard.press("Escape");
    await click('[title="Play"]');
    await page.getByText(/Playback ·/).waitFor();
    await click('[title="Reset playback"]');
    await click('[title="Explorer"]');
    await page.fill('[aria-label="Filter reports"]', "London");
    assert.equal(await page.locator("tbody tr").count(), 5);
    await page.getByText("Cards", { exact: true }).click();
    await click(".cards .entry");
    await click('dialog button:has-text("Bank")');
    await page.getByText("Reporting history").waitFor();
    await click('[title="Analytics"]');
    await click(".bar");
    await page.keyboard.press("Control+k");
    await page.fill("dialog input", "Frankfurt");
    await click("dialog .entry");
    await page.getByText("Report inaccuracy").waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
