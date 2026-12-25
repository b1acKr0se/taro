import { describe, expect, it } from "vitest";
import { commandEnvironment } from "./process.ts";

describe("commandEnvironment", () => {
  it("drops the launching agent's Paseo identity and keeps the rest", () => {
    const environment = commandEnvironment({ TARO_TRACKER: "/tmp/tracker" }, { PASEO_AGENT_ID: "a", PASEO_WORKSPACE_ID: "wks_1", PASEO_AGENT_CWD: "/x", PATH: "/usr/bin" });
    expect(environment).toEqual({ PATH: "/usr/bin", TARO_TRACKER: "/tmp/tracker" });
  });
});

import { run } from "./process.ts";

it("allows a cancelled child to flush before the fallback kill", async () => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300);
  const result = await run(process.execPath, ["-e", 'process.on("SIGTERM", () => { console.log("flushed"); process.exit(0); }); setInterval(() => {}, 1000);'], { signal: controller.signal, terminationGraceMs: 1000, timeoutMs: 3000 });
  clearTimeout(timer);
  expect(result.stdout).toContain("flushed");
  expect(result.code).toBe(0);
});

it("kills an unresponsive child after its grace period", async () => {
  const result = await run(process.execPath, ["-e", 'process.on("SIGTERM", () => {}); setInterval(() => {}, 1000);'], { timeoutMs: 200, terminationGraceMs: 100 });
  expect(result.timedOut).toBe(true);
  expect(result.code).toBeNull();
});

it("cancels pending and subsequent CLI requests until cleanup resets the scope", async () => {
  const { cancelCommands, resetCommandCancellation } = await import("./process.ts");
  const pending = run(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { timeoutMs: 5000 });
  const timer = setTimeout(() => cancelCommands(), 200);
  const started = Date.now();
  try {
    await expect(pending).rejects.toThrow("interrupted");
    await expect(run(process.execPath, ["-e", "process.exit(0)"])).rejects.toThrow("interrupted");
    expect(Date.now() - started).toBeLessThan(2000);
  } finally {
    clearTimeout(timer);
    resetCommandCancellation();
  }
  expect((await run(process.execPath, ["-e", "process.exit(0)"])).code).toBe(0);
});
