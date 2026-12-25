import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("runner stdout", () => {
  it("survives a closed parent pipe so finalization can continue", () => {
    const logging = 'let count = 0; const timer = setInterval(() => { console.log(++count); if (count === 100) clearInterval(timer); }, 1);';
    const run = (setup: string) => execFileSync("bash", ["-o", "pipefail", "-c", `node --experimental-strip-types --input-type=module -e '${setup} ${logging}' | head -n 0`], { cwd: process.cwd(), stdio: "pipe" });
    expect(() => run("")).toThrow();
    expect(() => run('import { guardStdoutPipe } from "./bench/stdio.ts"; guardStdoutPipe();')).not.toThrow();
  });
});
