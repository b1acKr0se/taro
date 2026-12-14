import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { localMergeInstruction, pullRequestMergeInstruction } from "../shared/execution";

// Accept's message points at the owner's Accept page for the path (TR-109): both must keep saying the same.
// Read with its line breaks folded, so rewrapping the text changes nothing here.
const skill = join(__dirname, "..", "skill");
const folded = (path: string) => readFileSync(path, "utf8").replace(/\s+/g, " ");
const accept = folded(join(skill, "phases", "accept.md"));
const delivery = folded(join(skill, "phases", "delivery.md"));
const tickets = readFileSync(join(skill, "reference", "tickets.md"), "utf8");

describe("the local-branch accept path (TR-109)", () => {
  it("is where Accept's message sends the owner", () => {
    expect(localMergeInstruction(`EXECUTION x — review-head: ${"c".repeat(40)}`, "main", "/home/user/notes-app")).toContain("as phases/accept.md says (local branch)");
    expect(accept).toContain("- **Local branch**, in this order:");
  });

  it("covers a moved head, a dirty or switched main checkout, a moved base and the fast-forward, in that order", () => {
    const path = accept.slice(accept.indexOf("**Local branch**"));
    const steps = ["is not the recorded review head", "uncommitted or untracked changes, or is not on", "If the base branch moved", "merge --ff-only"].map((step) => path.indexOf(step));
    expect(steps.every((at) => at > 0)).toBe(true);
    expect([...steps].sort((left, right) => left - right)).toEqual(steps);
  });

  it("keeps a clean rebase out of the records that read as presenting again", () => {
    expect(accept).toContain("never as a new review-head or EVIDENCE (both read as presenting again)");
  });

  it("presents again on any conflict, and records NOT-MERGED only for the main checkout", () => {
    expect(accept).toContain("If there was any conflict, even one you resolved, or the checks fail: the user has not seen it; present it again.");
    expect(accept).toContain("Record **NOT-MERGED** with the reason");
    expect(tickets).toMatch(/^\| NOT-MERGED \|[^\n]*`NOT-MERGED \d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z — /m);
  });
});

describe("the pull-request accept path (TR-110)", () => {
  const head = "d".repeat(40);
  const instruction = pullRequestMergeInstruction(`EXECUTION x — pr: https://github.com/o/r/pull/3, review-head: ${head}`, null, { method: "squash", baseBranch: "main", repoPath: "/home/user/notes-app" });
  const path = accept.slice(accept.indexOf("**Pull request**"), accept.indexOf("**Local branch**"));

  it("is where Accept's message sends the owner", () => {
    expect(instruction).toContain("as phases/accept.md says (pull request)");
    expect(accept).toContain("- **Pull request**, in this order:");
  });

  it("covers an earlier merge, the method, the clean check, the fast-forward and ACCEPTANCE, in that order", () => {
    const steps = ["already `MERGED`", "--merge|--rebase|--squash", "status --porcelain", "merge --ff-only origin/<base>", "Record ACCEPTANCE"].map((step) => path.indexOf(step));
    expect(steps.every((at) => at > 0)).toBe(true);
    expect([...steps].sort((left, right) => left - right)).toEqual(steps);
  });

  it("never falls back to another method, and closes a merged pull request whose local base could not follow", () => {
    expect(path).toContain("If GitHub refuses the method: never try another. Record **NOT-MERGED**");
    expect(path).toContain("local <base> not updated: <reason>");
    expect(path).not.toContain("**NOT-SYNCED**");
  });
});

describe("where the acceptance card goes (TR-131)", () => {
  const template = readFileSync(join(__dirname, "..", "templates", "messages", "request-changes.md"), "utf8");

  it("is under the delivering turn, so that turn ends with done: and later replies with waiting:", () => {
    expect(delivery).toMatch(/End the delivering turn with `done: …` as its last line, never `waiting:`/);
    expect(delivery).toMatch(/`waiting: acceptance of <ID>` is only for a later reply while you await acceptance/);
    expect(delivery).toMatch(/the turn that delivers again ends with `done: …`/);
    expect(template).toContain("End the turn that delivers again with `done: …`");
  });

  it("tells the owner to move the ticket itself when the plugin's write failed", () => {
    expect(delivery).toMatch(/[Ii]f\s+the ticket still reads Awaiting acceptance, the plugin's write failed: move it yourself/);
  });
});
