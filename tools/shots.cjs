// node shots.cjs <playwright module> <list.json> <out dir> — captures every shot of a list in ONE browser.
// The list is the one `taro evidence <ID> --list` reads: {ux, review?, shots:[{file, caption, covers,
// url, clicks?, theme?, width?, height?, selector?}]}. Per shot: url (required), clicks (texts, "=" prefix for
// an exact match), theme "dark"|"light" (default light), width/height (default 1440x900), selector (crop to it).
// Opens the app once and switches theme and viewport in place; waits for the page to settle instead of fixed
// sleeps: a shot after the first takes well under a second where shot.cjs starts a browser and sleeps 4 s plus 2.5 s per click for each image.
const fs = require("fs");
const path = require("path");
const [, , playwrightPath, listPath, outDir] = process.argv;
if (!playwrightPath || !listPath || !outDir) {
  console.error("usage: node shots.cjs <playwright module> <list.json> <out dir>");
  process.exit(2);
}
const { chromium } = require(playwrightPath);
const list = JSON.parse(fs.readFileSync(listPath, "utf8"));

// Settled: the page has text and its length held still for two polls (Paseo's web app never goes network-idle
// and keeps mutating, so neither networkidle nor a mutation-quiet wait ends early).
async function settle(page, maxMs) {
  const deadline = Date.now() + maxMs;
  let last = -1;
  let held = 0;
  while (Date.now() < deadline && held < 2) {
    const length = await page.evaluate(() => document.body.innerText.length).catch(() => 0);
    held = length > 0 && length === last ? held + 1 : 0;
    last = length;
    await page.waitForTimeout(120);
  }
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const problems = [];
  // One page for the whole list: a theme or viewport change is applied in place, and the page reloads only
  // when the address changes or the shot before clicked (the app takes about 3 s to draw from cold).
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on("pageerror", (error) => problems.push(`${error}`));
  let current = null;
  let dirty = false;
  for (const shot of list.shots) {
    await page.emulateMedia({ colorScheme: shot.theme === "dark" ? "dark" : "light" });
    await page.setViewportSize({ width: shot.width || 1440, height: shot.height || 900 });
    if (current !== shot.url || dirty) {
      await page.goto(shot.url, { waitUntil: "domcontentloaded" }).catch((error) => problems.push(`${shot.file}: goto ${error.message.split("\n")[0]}`));
      current = shot.url;
      dirty = false;
    }
    await settle(page, 8000);
    for (const text of shot.clicks || []) {
      const exact = text.startsWith("=");
      const target = page.getByText(exact ? text.slice(1) : text, { exact }).filter({ visible: true }).first();
      await target.click({ timeout: 8000 }).catch((error) => problems.push(`${shot.file}: click ${text}: ${error.message.split("\n")[0]}`));
      dirty = true;
      await settle(page, 3000);
    }
    const target = path.join(outDir, shot.file);
    if (shot.selector) await page.locator(shot.selector).first().screenshot({ path: target }).catch((error) => problems.push(`${shot.file}: ${error.message.split("\n")[0]}`));
    else await page.screenshot({ path: target });
    console.log(`captured ${shot.file}`);
  }
  await browser.close();
  if (problems.length > 0) console.log(problems.slice(0, 15).join("\n"));
  process.exit(problems.length > 0 ? 1 : 0);
})();
