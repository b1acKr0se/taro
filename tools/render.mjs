// node tools/render.mjs <component> <fixture> <light|dark> <out.png>   — one Taro component, no daemon.
// node tools/render.mjs --list                                         — components and their fixtures.
// Playwright comes from TARO_PLAYWRIGHT (a module directory, as for tools/shot.cjs) or a plain `playwright` install.
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

async function bundle() {
  const result = await build({
    entryPoints: [resolve(root, "tools/render/entry.tsx")],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    jsx: "automatic",
    target: "es2022",
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"development"', __DEV__: "true", global: "globalThis" },
    resolveExtensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".js", ".mjs", ".json"],
    alias: {
      "react-native": "react-native-web",
      "@getpaseo/plugin/client/react-native": resolve(root, "tools/render/stubs/plugin-native.tsx"),
      "@getpaseo/plugin/client/ui": resolve(root, "tools/render/stubs/plugin-ui.tsx"),
      "@getpaseo/plugin/client": resolve(root, "tools/render/stubs/plugin-client.tsx"),
    },
    nodePaths: [resolve(root, "node_modules")],
  });
  return result.outputFiles[0].text;
}

/** Names only: the registry has no React in it, so Node can run it. */
async function registry() {
  const result = await build({ entryPoints: [resolve(root, "tools/render/registry.ts")], bundle: true, write: false, format: "esm", platform: "node", logLevel: "error" });
  return (await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`)).FIXTURE_NAMES;
}

const [, , first, fixture, themeName = "light", out, ...clicks] = process.argv;
const names = await registry();
if (first === "--list" || first === undefined) {
  for (const [component, fixtures] of Object.entries(names)) console.log(`${component}: ${fixtures.join(", ")}`);
  console.log("usage: node tools/render.mjs <component> <fixture> <light|dark> <out.png> [click text…]");
  process.exit(first === undefined ? 1 : 0);
}
if (!names[first] || (fixture && !names[first].includes(fixture))) {
  console.error(`render: no ${names[first] ? `fixture ${fixture} for ${first}` : `component ${first}`}; try --list`);
  process.exit(1);
}
if (!fixture || !out || !["light", "dark"].includes(themeName)) {
  console.error("usage: node tools/render.mjs <component> <fixture> <light|dark> <out.png> [click text…]");
  process.exit(1);
}

const started = Date.now();
const code = await bundle();
let playwright;
try {
  playwright = require(process.env.TARO_PLAYWRIGHT ?? "playwright");
} catch {
  console.error("render: Playwright not found; set TARO_PLAYWRIGHT to a playwright module directory (as for tools/shot.cjs)");
  process.exit(1);
}
const browser = await playwright.chromium.launch();
try {
  // A modal fills the window, not its mount: TARO_VIEWPORT=<width>x<height> sets the window (default 800x600).
  const [viewWidth, viewHeight] = (process.env.TARO_VIEWPORT ?? "800x600").split("x").map(Number);
  const page = await browser.newPage({ viewport: { width: viewWidth, height: viewHeight }, deviceScaleFactor: 2, colorScheme: themeName });
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => {
    if (message.text().startsWith("render harness")) problems.push(message.text());
  });
  await page.setContent('<!doctype html><html><body style="margin:0"><div id="root"></div></body></html>');
  await page.evaluate((request) => { window.__render = request; }, { component: first, fixture, theme: themeName });
  await page.addScriptTag({ content: code });
  await page.waitForFunction(() => window.__rendered === true, null, { timeout: 10_000 }).catch(() => {});
  await page.waitForTimeout(300);
  // Texts to press, in order, for a state a fixture cannot start in (an opened list): `many-children` then `"children done"`.
  for (const text of clicks) {
    await page.getByText(text).first().click({ timeout: 5_000 }).catch(() => problems.push(`render harness: nothing to press with the text "${text}"`));
    await page.waitForTimeout(200);
  }
  if (problems.length > 0 || !(await page.evaluate(() => window.__rendered === true))) {
    console.error(`render failed:\n${problems.slice(0, 8).join("\n")}\nThis component may need the daemon path (see tools/render/README.md).`);
    process.exit(1);
  }
  await page.locator("#root").screenshot({ path: resolve(out) });
  console.log(`${out} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
} finally {
  await browser.close();
}
