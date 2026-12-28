// node clip-shot.cjs <playwright module> <url> <out.png> <from text> <to text> [click text...]
// Screenshots only a part of Paseo's web app: after the clicks (`=` prefix for an exact match), from the top
// of the first visible <from text> to the bottom of the last visible <to text> (`2:` picks the second match), as wide as their nearest
// common box. The viewport is tall (HEIGHT, 6000 by default) so a long view such as a plan draws whole
// without scrolling. WIDTH sets the width (1440); PHONE=1 is a 390 px phone that opens the menu, then Taro,
// before the clicks; COLOR_SCHEME=dark draws Paseo's dark theme. "Skip setup" is pressed when it shows.
// A click text `2:View plan` presses the second visible match, `@<label>` an element by its accessibility
// label (an image). A <from text> of `-` screenshots the whole window instead (with HEIGHT, e.g. 844 on a phone).
const [, , playwrightPath, url, out, fromText, toText, ...clicks] = process.argv;
const { chromium } = require(playwrightPath);

function locate(page, text) {
  // `@<words>`: an element labelled with them (an image's accessibility label), not its text.
  if (text.startsWith("@")) return page.getByLabel(text.slice(1)).filter({ visible: true });
  const exact = text.startsWith("=");
  return page.getByText(exact ? text.slice(1) : text, { exact }).filter({ visible: true });
}

/** `2:View plan` is the second visible match; a text without a number is the first (`last` for the clip's end). */
function pick(page, spec, last = false) {
  const nth = /^(\d+):(.*)$/.exec(spec);
  if (nth === null) return last ? locate(page, spec).last() : locate(page, spec).first();
  return locate(page, nth[2]).nth(Number(nth[1]) - 1);
}

(async () => {
  const phone = process.env.PHONE === "1";
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: phone ? 390 : Number(process.env.WIDTH || 1440), height: Number(process.env.HEIGHT || 6000) },
    isMobile: phone,
    hasTouch: phone,
    colorScheme: process.env.COLOR_SCHEME === "dark" ? "dark" : "light",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(url, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(3000);
  // A fresh browser gets Paseo's welcome sheet, a few seconds after the page loads.
  await locate(page, "Skip setup").first().click({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1000);
  if (phone) {
    await page.getByRole("button", { name: "Open menu" }).first().click({ timeout: 8000 }).catch((error) => errors.push(`open menu: ${error.message.split("\n")[0]}`));
    await page.waitForTimeout(2500);
  }
  for (const click of phone ? ["=Taro", ...clicks] : clicks) {
    await pick(page, click).click({ timeout: 8000 }).catch((error) => errors.push(`click ${click}: ${error.message.split("\n")[0]}`));
    await page.waitForTimeout(2500);
  }
  // Images load lazily: give them a moment once the view is open.
  await page.waitForTimeout(2000);
  if (fromText === "-") {
    // The whole window, for a view that covers it (the image viewer).
    await page.screenshot({ path: out });
    console.log(errors.slice(0, 15).join("\n"));
    await browser.close();
    return;
  }
  const from = pick(page, fromText);
  const to = pick(page, toText, true);
  const ends = await Promise.all([from.elementHandle({ timeout: 8000 }), to.elementHandle({ timeout: 8000 })]).catch((error) => {
    console.log(`not found: ${error.message.split("\n")[0]}; the whole page is in ${out}`);
    return null;
  });
  if (ends === null) {
    await page.screenshot({ path: out });
    console.log(errors.slice(0, 15).join("\n"));
    await browser.close();
    process.exit(1);
  }
  const box = await page.evaluate(
    ([start, end]) => {
      // The nearest box holding both ends, for the clip's left and right edges.
      let common = start;
      while (common !== null && !common.contains(end)) common = common.parentElement;
      const area = (common ?? document.body).getBoundingClientRect();
      const top = start.getBoundingClientRect().top;
      const bottom = end.getBoundingClientRect().bottom;
      return { x: area.left, y: top, width: area.width, height: bottom - top };
    },
    ends,
  );
  const pad = 16;
  const clip = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.width + 2 * pad, height: box.height + 2 * pad };
  await page.screenshot({ path: out, clip });
  console.log("clip", JSON.stringify(clip));
  console.log(errors.slice(0, 15).join("\n"));
  await browser.close();
})();
