import { describe, expect, it } from "vitest";

import { evidenceSummary, judgeEvidence, parseEvidence } from "./evidence";

const record = (...lines: string[]) => ["EXECUTION 2026-10-13T10:00Z — owner o", "", "EVIDENCE 2026-10-13T11:00Z — before FINAL", ...lines].join("\n");
const change = (files: string[] = []) => ({ investigation: false, existingFiles: new Set(files) });
const judge = (notes: string | null, options: Parameters<typeof judgeEvidence>[1] = change()) => judgeEvidence(parseEvidence(notes), options);

describe("parseEvidence and judgeEvidence", () => {
  it("asks for an EVIDENCE record when there are no notes or none of that kind", () => {
    expect(parseEvidence(null)).toBeNull();
    expect(judge(null).missing).toEqual(["an EVIDENCE record"]);
    expect(judge("MILESTONE 2026-10-13T10:00Z — check: npm test — ok").missing).toEqual(["an EVIDENCE record"]);
    expect(judge(null).complete).toBe(false);
  });

  it("completes a change with a check, a review and an existing screenshot", () => {
    const judged = judge(
      record("check: npm test — 37 files, 360 passed", "review: one independent round (Opus) — 2 findings (1 high, 1 medium), fixed", "ux: own pass fixed 2; reviewer — nothing open", "coverage: the board — board-phone.png", "screenshot: board-phone.png — the board on a phone"),
      change(["board-phone.png"]),
    );
    expect(judged).toEqual({
      checks: [{ command: "npm test", result: "37 files, 360 passed" }],
      review: "one independent round (Opus) — 2 findings (1 high, 1 medium), fixed",
      screenshots: [{ file: "board-phone.png", caption: "the board on a phone", present: true }],
      screenshotsNone: null,
      ux: "own pass fixed 2; reviewer — nothing open",
      coverage: [{ section: "the board", files: ["board-phone.png"] }],
      missing: [],
      complete: true,
    });
  });

  it("lets the newest record win over an older complete one", () => {
    const older = record("check: npm test — ok", "review: self", "screenshots: none — nothing drawn: no visible change");
    const notes = `${older}\n\nEVIDENCE 2026-10-13T12:00Z — again\ncheck: npm run typecheck — clean`;
    expect(judge(notes).missing).toEqual(["the review outcome", "screenshots (a visible change always has them; for a change with nothing drawn: screenshots: none — nothing drawn: <why>)"]);
  });

  it("accepts each separator, any label case and a bullet", () => {
    for (const separator of [" — ", " -- ", " - "]) {
      const judged = judge(record(`- CHECK: npm test${separator}12 passed`, `Review: self${separator}clean`, `Screenshots: none${separator}nothing drawn: no visible change`));
      expect(judged.checks).toEqual([{ command: "npm test", result: "12 passed" }]);
      expect(judged.screenshotsNone).toBe("nothing drawn: no visible change");
      expect(judged.complete).toBe(true);
    }
  });

  it("keeps capitalised labels without a bullet inside the record", () => {
    const judged = judge(record("CHECK: npm test — 5 passed", "REVIEW: clean", "SCREENSHOTS: none — nothing drawn: no visible change"));
    expect(judged.checks).toEqual([{ command: "npm test", result: "5 passed" }]);
    expect(judged.review).toBe("clean");
    expect(judged.complete).toBe(true);
    // A real REVIEW record after the evidence is not taken into it.
    const later = judge(`${record("check: npm test — 5 passed", "review: clean", "screenshots: none — nothing drawn: no ui")}\n\nREVIEW 2026-10-13T12:00Z — reviewer r over main..taro/sh-12 (\"fix first\"): F1 open\nfindings: claude-sonnet-5-5 — high 1, medium 0, low 0\nverdict: findings`);
    expect(later.review).toBe("clean");
  });

  it("prefers the em dash, so a command may hold dashes", () => {
    expect(judge(record("check: npm test -- --run — 3 passed")).checks).toEqual([{ command: "npm test -- --run", result: "3 passed" }]);
  });

  it("needs only a check for an investigation", () => {
    const investigation = { investigation: true, existingFiles: new Set<string>() };
    expect(judge(record("check: grep -rn foo src — 2 hits"), investigation).complete).toBe(true);
    expect(judge(record("review: self"), investigation).missing).toEqual(["a check with its result"]);
  });

  it("asks for the visual check whenever screenshots are listed (TR-060)", () => {
    const shot = "coverage: the list — a.png\nscreenshot: a.png — the list on a phone";
    expect(judge(record("check: npm test — ok", "review: self", shot), change(["a.png"])).missing).toEqual(["the visual check (ux:)"]);
    expect(judge(record("check: npm test — ok", "review: self", "ux:", shot), change(["a.png"])).missing).toEqual(["the visual check (ux:)"]);
    // In capitals and bulleted, it still belongs to the record.
    const judged = judge(record("check: npm test — ok", "review: self", "UX: reviewer — Submit was half-hidden, fixed", shot), change(["a.png"]));
    expect(judged.ux).toBe("reviewer — Submit was half-hidden, fixed");
    expect(judged.complete).toBe(true);
    expect(judge(record("check: npm test — ok", "review: self", "- **ux:** nothing open", shot), change(["a.png"])).complete).toBe(true);
  });

  it("does not ask for the visual check without screenshots or for an investigation", () => {
    expect(judge(record("check: npm test — ok", "review: self", "screenshots: none — nothing drawn: no visible change")).complete).toBe(true);
    expect(judge(record("check: grep -rn x src — 2 hits", "screenshot: a.png — c"), { investigation: true, existingFiles: new Set(["a.png"]) }).complete).toBe(true);
  });

  it("asks for a caption on every screenshot, with or without a separator (TR-055)", () => {
    for (const line of ["screenshot: a.png", "screenshot: a.png — ", "screenshot: a.png -"]) {
      const judged = judge(record("check: npm test — ok", "review: self", "ux: nothing open", "coverage: the list — a.png", line), change(["a.png"]));
      expect(judged.complete).toBe(false);
      expect(judged.missing).toEqual(["a caption for screenshot a.png"]);
    }
    expect(judge(record("check: npm test — ok", "review: self", "ux: own pass fixed 2; reviewer — nothing open", "coverage: the list — b.png", "screenshot: b.png"), change([])).missing).toEqual(["a caption for screenshot b.png", "screenshot file b.png"]);
  });

  it("names a missing screenshot file, and requires every listed one", () => {
    const notes = record("check: npm test — ok", "review: self", "ux: own pass fixed 2; reviewer — nothing open", "coverage: the list — a.png, b.png", "screenshot: a.png — one", "screenshot: b.png — two");
    expect(judge(notes, change(["a.png"])).missing).toEqual(["screenshot file b.png"]);
    expect(judge(notes, change(["a.png", "b.png"])).complete).toBe(true);
  });

  it("rejects a file name with a folder or `..`", () => {
    for (const file of ["sub/a.png", "..\\a.png", "../a.png", "a..png"]) {
      const judged = judge(record("check: x — ok", "review: self", "ux: own pass fixed 2; reviewer — nothing open", `coverage: the list — ${file}`, `screenshot: ${file} — c`), change([file, "a.png"]));
      expect(judged.complete).toBe(false);
      expect(judged.screenshots[0]?.present).toBe(false);
      expect(judged.missing[0]).toContain("plain file name");
    }
  });

  it("does not take `screenshots: none` without a reason", () => {
    for (const line of ["screenshots: none", "screenshots: none — "]) {
      const judged = judge(record("check: x — ok", "review: self", line));
      expect(judged.complete).toBe(false);
      expect(judged.screenshotsNone).toBeNull();
      expect(judged.missing).toHaveLength(1);
    }
  });

  it("takes `screenshots: none` only as nothing drawn, whatever the other reason (TR-305)", () => {
    const skipped = judge(record("check: x — ok", "review: self", "ux: not looked at", "screenshots: none — needs a running agent, not run"));
    expect(skipped.complete).toBe(false);
    expect(skipped.missing[0]).toContain("nothing drawn");
    expect(judge(record("check: x — ok", "review: self", "screenshots: none — Nothing drawn: server only")).complete).toBe(true);
    // Accepted tickets keep the reasons they were accepted with.
    expect(judge(record("check: x — ok", "review: self", "screenshots: none — API only"), { investigation: false, existingFiles: new Set(), accepted: true }).complete).toBe(true);
  });

  it("holds a listed screenshot to its file even beside `none`", () => {
    const notes = record("check: x — ok", "review: self", "ux: own pass fixed 2; reviewer — nothing open", "screenshots: none — nothing drawn: headless", "coverage: the list — a.png", "screenshot: a.png — c");
    expect(judge(notes).missing).toEqual(["screenshot file a.png"]);
    expect(judge(notes, change(["a.png"])).complete).toBe(true);
  });

  it("reads `screenshot: none` like `screenshots: none`", () => {
    const judged = judge(record("check: npm test — ok", "review: self-review — clean", "screenshot: none — nothing drawn: no visible change"));
    expect(judged.screenshots).toEqual([]);
    expect(judged.screenshotsNone).toBe("nothing drawn: no visible change");
    expect(judged.complete).toBe(true);
  });

  it("does not count a check without a result", () => {
    for (const line of ["check: npm test", "check: npm test — ", "check: npm test -"]) {
      const judged = judge(record(line, "review: self", "screenshots: none — nothing drawn: x"));
      expect(judged.checks).toEqual([]);
      expect(judged.missing).toEqual(["a check with its result"]);
    }
  });

  it("asks for the coverage map whenever screenshots are listed, and holds it to them (TR-079)", () => {
    const base = ["check: npm test — ok", "review: self", "ux: values start at one x; placeholders: none", "screenshot: parent-phone.png — a parent with children", "screenshot: parent-desktop.png — the same, wide"];
    const files = change(["parent-phone.png", "parent-desktop.png"]);
    expect(judge(record(...base), files).missing).toEqual(["the coverage map (coverage: <section or state> — <screenshot>)"]);
    // A section with no screenshot is named, as is a file the record never lists.
    expect(judge(record(...base, "coverage: Children — none", "coverage: Summary"), files).missing).toEqual(["a screenshot for Children (coverage:)", "a screenshot for Summary (coverage:)"]);
    expect(judge(record(...base, "coverage: Children — parent-tablet.png"), files).missing).toEqual(["a screenshot: line for parent-tablet.png, which the coverage of Children names"]);
    // Commas, "and", "+", backticks and capitals all read; a dash inside the section stays in it.
    const judged = judge(record(...base, "- COVERAGE: Ticket tab - Children — `parent-phone.png`, parent-desktop.png", "Coverage: Empty state — parent-phone.png and parent-desktop.png + parent-phone.png"), files);
    expect(judged.coverage).toEqual([
      { section: "Ticket tab - Children", files: ["parent-phone.png", "parent-desktop.png"] },
      { section: "Empty state", files: ["parent-phone.png", "parent-desktop.png", "parent-phone.png"] },
    ]);
    expect(judged.complete).toBe(true);
  });

  it("asks no coverage map without screenshots, of an investigation, or of an accepted ticket", () => {
    expect(judge(record("check: npm test — ok", "review: self", "screenshots: none — nothing drawn: skill text only")).complete).toBe(true);
    const shots = record("check: npm test — ok", "review: self", "ux: nothing open", "screenshot: a.png — c");
    expect(judge(shots, { investigation: true, existingFiles: new Set(["a.png"]) }).complete).toBe(true);
    expect(judge(shots, { ...change(["a.png"]), accepted: true }).complete).toBe(true);
    // Accepted still reports what it always did.
    expect(judge(record("check: npm test — ok", "review: self", "screenshot: a.png — c"), { ...change(["a.png"]), accepted: true }).missing).toEqual(["the visual check (ux:)"]);
  });

  it("ignores other lines", () => {
    expect(judge(record("some prose", "note: x", "check: a — b")).checks).toHaveLength(1);
  });
});

describe("evidenceSummary", () => {
  it("counts checks and screenshots, singular and plural", () => {
    const one = judge(record("check: npm test — ok", "review: clean", "ux: own pass fixed 2; reviewer — nothing open", "coverage: the list — a.png", "screenshot: a.png — wide"), change(["a.png"]));
    expect(evidenceSummary(one)).toBe("1 check · review · 1 screenshot");
    const two = judge(record("check: npm test — ok", "check: npm run typecheck — clean", "review: clean", "ux: own pass fixed 2; reviewer — nothing open", "coverage: the list — a.png, b.png", "screenshot: a.png — wide", "screenshot: b.png — phone"), change(["a.png", "b.png"]));
    expect(evidenceSummary(two)).toBe("2 checks · review · 2 screenshots");
  });

  it("gives the reason when there are no screenshots, and only a check for an investigation", () => {
    expect(evidenceSummary(judge(record("check: npm test — ok", "review: clean", "screenshots: none — nothing drawn: no visible change")))).toBe("1 check · review · no screenshots: nothing drawn: no visible change");
    expect(evidenceSummary(judge(record("check: grep -rn retry src — 3 call sites"), { investigation: true, existingFiles: new Set() }))).toBe("1 check");
  });

  it("names what is missing when incomplete", () => {
    expect(evidenceSummary(judge(null))).toBe("Evidence missing: an EVIDENCE record");
    expect(evidenceSummary(judge(record("check: npm test — ok")))).toBe("Evidence missing: the review outcome, screenshots (a visible change always has them; for a change with nothing drawn: screenshots: none — nothing drawn: <why>)");
  });
});
