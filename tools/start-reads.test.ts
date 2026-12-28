import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROLES, startPages } from "./start-reads-parse.ts";

const ROOT = join(import.meta.dirname, "..");

describe("startPages", () => {
  it("reads pages across a line break, with this page as the role's own", () => {
    const text = "Before your first command read only SKILL.md, this page, `reference/shell.md` and\n`reference/formats.md`; read the rest later.";
    expect(startPages("owner", text)).toEqual(["SKILL.md", "roles/owner.md", "reference/shell.md", "reference/formats.md"]);
  });

  it("is undefined without the sentence", () => {
    expect(startPages("manager", "Read this page first.")).toBeUndefined();
  });

  it.each(ROLES)("names existing pages on the %s page when it has the sentence", (role) => {
    const text = readFileSync(join(ROOT, "skill", "roles", `${role}.md`), "utf8");
    const pages = startPages(role, text);
    if (pages === undefined) return;
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) expect(() => readFileSync(join(ROOT, "skill", page), "utf8")).not.toThrow();
  });

  it.each(["implementer", "reviewer", "researcher", "owner"])("the %s page has the sentence", (role) => {
    expect(startPages(role, readFileSync(join(ROOT, "skill", "roles", `${role}.md`), "utf8"))).toBeDefined();
  });
});

describe("node tools/start-reads.ts", () => {
  const run = (...args: string[]) => spawnSync("node", [join(ROOT, "tools", "start-reads.ts"), ...args], { encoding: "utf8" });

  it("prints a row per role and step, before → after", () => {
    execFileSync("git", ["-C", ROOT, "rev-parse", "--verify", "HEAD"]);
    const result = run("--ref", "HEAD");
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^implementer {2}start {2}\d+ → \d+$/m);
    expect(result.stdout).toMatch(/^steps {2}level medium {2}\d+ → \d+$/m);
  });

  it("prints only one role's rows with --role", () => {
    const result = run("--ref", "HEAD", "--role", "owner");
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^owner {2}start/m);
    expect(result.stdout).not.toMatch(/^implementer/m);
  });

  it("names an unknown ref and exits 1", () => {
    const result = run("--ref", "nosuchref");
    expect(result.status).toBe(1);
    expect(result.stdout.trim()).toBe("unknown git ref: nosuchref");
  });
});
