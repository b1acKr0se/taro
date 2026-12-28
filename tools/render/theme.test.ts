import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { THEMES } from "./theme";

/** Paseo's web app, where its palette lives minified (the package ships the type only). */
function webAppBundle(): string | null {
  const cliRoot = join(process.execPath, "..", "..", "lib", "node_modules", "@getpaseo", "cli", "node_modules", "@getpaseo", "server", "dist", "server", "web-ui", "_expo", "static", "js", "web");
  if (!existsSync(cliRoot)) return null;
  // The app's main script is the largest "index-*.js" there; the others are small lazy chunks.
  const files = readdirSync(cliRoot).filter((name) => name.startsWith("index-") && name.endsWith(".js")).map((name) => join(cliRoot, name));
  const main = files.sort((a, b) => statSync(b).size - statSync(a).size)[0];
  return main === undefined ? null : readFileSync(main, "utf8").toLowerCase();
}

describe("render harness themes", () => {
  it("draw the same palette keys in light and dark", () => {
    expect(Object.keys(THEMES.dark.colors).sort()).toEqual(Object.keys(THEMES.light.colors).sort());
  });

  const bundle = webAppBundle();
  it.skipIf(bundle === null)("still hold colours that Paseo's web app ships", () => {
    const missing = Object.entries(THEMES).flatMap(([theme, { colors }]) =>
      Object.entries(colors).filter(([, value]) => !bundle!.includes(`"${value.toLowerCase()}"`)).map(([key, value]) => `${theme}.${key} ${value}`),
    );
    expect(missing).toEqual([]);
  });
});
