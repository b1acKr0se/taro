// node shots.cjs <playwright module> <list.json> <out dir> — captures every shot of a list in one browser, groups at the same time.
// The list is the one `taro evidence <ID> --list` reads: {ux, review?, shots:[{file, caption, covers,
// url, clicks?, theme?, width?, height?, selector?}]}. Per shot: url (required), clicks (texts, "=" prefix for
// an exact match), theme "dark"|"light" (default light), width/height (default 1440x900), selector (crop to it).
// Each group of shots (same viewport, theme and address, no clicks between) shares one fresh browser context, and the
// groups run at the same time; the page settles instead of fixed sleeps, where shot.cjs starts a browser and sleeps
// 4 s plus 2.5 s per click for each image. The first-run welcome is dismissed. A phone width (500 or less) is a touch device.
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
  // A fresh context (so a phone is loaded as a phone is, and no earlier click's state carries over) starts a group
  // when the viewport, theme or address changes or the shot before clicked (the theme is set when the context is created: switched in place, one sidebar stayed light).
  // The groups share nothing, so they run at the same time: the list takes about as long as its slowest group.
  const groups = [];
  let previous = null;
  for (const shot of list.shots) {
    const size = `${shot.width || 1440}x${shot.height || 900}/${shot.theme === "dark" ? "dark" : "light"}`;
    const continues = previous !== null && previous.size === size && previous.shot.url === shot.url && (previous.shot.clicks || []).length === 0;
    if (continues) groups[groups.length - 1].push(shot);
    else groups.push([shot]);
    previous = { size, shot };
  }
  async function capture(group) {
    const width = group[0].width || 1440;
    const context = await browser.newContext({ viewport: { width, height: group[0].height || 900 }, hasTouch: width <= 500, isMobile: width <= 500, colorScheme: group[0].theme === "dark" ? "dark" : "light" });
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(`${error}`));
    await page.goto(group[0].url, { waitUntil: "domcontentloaded" }).catch((error) => problems.push(`${group[0].file}: goto ${error.message.split("\n")[0]}`));
    await settle(page, 8000);
    // Paseo's first-run welcome covers a fresh browser's page; it is not what the shot shows.
    const skip = page.getByText("Skip setup", { exact: true }).filter({ visible: true }).first();
    if (await skip.count().catch(() => 0)) {
      await skip.click({ timeout: 3000 }).catch(() => {});
      // The sheet slides away: wait until it is gone, not just clicked.
      await skip.waitFor({ state: "hidden", timeout: 4000 }).catch(() => {});
      await page.getByText("Welcome to Paseo").first().waitFor({ state: "hidden", timeout: 4000 }).catch(() => {});
      await settle(page, 3000);
    }
    for (const shot of group) {
      for (const text of shot.clicks || []) {
        const exact = text.startsWith("=");
        const target = page.getByText(exact ? text.slice(1) : text, { exact }).filter({ visible: true }).first();
        await target.click({ timeout: 8000 }).catch((error) => problems.push(`${shot.file}: click ${text}: ${error.message.split("\n")[0]}`));
        await settle(page, 3000);
      }
      const target = path.join(outDir, shot.file);
      if (shot.selector) await page.locator(shot.selector).first().screenshot({ path: target }).catch((error) => problems.push(`${shot.file}: ${error.message.split("\n")[0]}`));
      else await page.screenshot({ path: target });
      console.log(`captured ${shot.file}`);
    }
    await context.close();
  }
  await Promise.all(groups.map(capture));
  await browser.close();
  if (problems.length > 0) console.log(problems.slice(0, 15).join("\n"));
  process.exit(problems.length > 0 ? 1 : 0);
})();
