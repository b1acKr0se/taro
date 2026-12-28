import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (page: string) => readFileSync(join(import.meta.dirname, page), "utf8").replace(/\s+/g, " ");

describe("parallel children in the skill pages", () => {
  it("runs children at once by default, waiting only for one a child uses or shares a file with", () => {
    const build = read("phases/build.md");
    expect(build).toContain("Children run at once by default");
    expect(build).toContain("A child waits only for a child it uses, or shares a file with");
    expect(read("levels/high.md")).toContain("Parallel is the default");
  });

  it("lets children change different parts of one file by marking it shared", () => {
    expect(read("phases/build.md")).toContain("(shared: …)");
    expect(read("templates/definition-of-done.md")).toContain("(shared: <the part only this child changes>)");
  });

  it("starts each with the worktree option on the child's branch, within the thread check", () => {
    const build = read("phases/build.md");
    expect(build).toContain("taro agent start <job> <child id> … --worktree");
    expect(build).toContain("taro/<child id>");
    expect(build).toContain("only as many as the thread check allows");
  });

  it("merges verified children in Parts order and leaves a same-line conflict to the owner", () => {
    const build = read("phases/build.md");
    expect(build).toContain("a merge conflict on the same lines is yours to resolve");
    expect(build).toContain("merge each into your branch once verified, in Parts order");
  });
});
