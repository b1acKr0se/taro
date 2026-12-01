import { describe, expect, it } from "vitest";

import { splitChoice } from "./plan";
import { cardImageOrder, choiceRow, MOCKUP_MIN_WIDTH, mockupColumns, PLAN_WIDE_WIDTH, planEyebrow } from "./plan-layout";

const row = (item: string) => choiceRow(splitChoice(item));

describe("choiceRow", () => {
  it("splits a choice into the call and its why", () => {
    expect(row("Hide is its own state — Park archives the owner")).toEqual({ choice: "Hide is its own state", chosen: "", why: "Park archives the owner", yourAnswer: false });
  });

  it("turns a closing 'your answer' into a tag, wherever the owner wrote it", () => {
    expect(row("Stored by the daemon — your answer.")).toEqual({ choice: "Stored by the daemon", chosen: "", why: "", yourAnswer: true });
    expect(row("Stored by the daemon — every device sees it — your answer")).toMatchObject({ why: "every device sees it", yourAnswer: true });
    expect(row("Stored by the daemon (your answer) — every device sees it")).toMatchObject({ choice: "Stored by the daemon", why: "every device sees it", yourAnswer: true });
    expect(row("Comes back on new activity, as you answered — x")).toMatchObject({ yourAnswer: false });
  });

  it("reads a high plan's default apart from its why", () => {
    expect(row("Index in the background — default: rebuild at start — a search never reads every note")).toEqual({
      choice: "Index in the background",
      chosen: "rebuild at start",
      why: "a search never reads every note",
      yourAnswer: false,
    });
    expect(row("Index — default: on")).toMatchObject({ chosen: "on", why: "" });
  });
});

describe("planEyebrow", () => {
  it("names the ticket and its level", () => {
    expect(planEyebrow("NA-031", "medium")).toBe("NA-031 · medium plan");
    expect(planEyebrow("NA-031", null)).toBe("NA-031 · plan");
    expect(planEyebrow(null, null)).toBe("Plan");
  });
});

describe("mockupColumns", () => {
  it("puts each mockup under the last at full width on a phone", () => {
    expect(mockupColumns(358, 3, 16)).toEqual({ columns: 1, each: 358 });
    expect(mockupColumns(PLAN_WIDE_WIDTH - 1, 2, 16).columns).toBe(1);
  });

  it("sets a screen's mockups side by side on a wide page, wrapping before they get too narrow", () => {
    expect(mockupColumns(800, 2, 16)).toEqual({ columns: 2, each: 392 });
    expect(mockupColumns(800, 3, 16)).toEqual({ columns: 3, each: 256 });
    const many = mockupColumns(800, 5, 16);
    expect(many.columns).toBe(3);
    expect(many.each).toBeGreaterThanOrEqual(MOCKUP_MIN_WIDTH);
  });

  it("gives one column for nothing to lay out", () => {
    expect(mockupColumns(800, 0, 16)).toEqual({ columns: 1, each: 800 });
  });
});

describe("cardImageOrder", () => {
  it("puts the states after the change first, keeping their order", () => {
    const files = ["mockup-board-before-desktop.png", "mockup-board-after-desktop.png", "mockup-list-phone.png", "before.png"].map((file) => ({ file }));
    expect(cardImageOrder(files).map((image) => image.file)).toEqual(["mockup-board-after-desktop.png", "mockup-list-phone.png", "mockup-board-before-desktop.png", "before.png"]);
  });

  it("does not read 'before' inside a longer word", () => {
    expect(cardImageOrder([{ file: "mockup-beforehand.png" }, { file: "b.png" }]).map((image) => image.file)).toEqual(["mockup-beforehand.png", "b.png"]);
  });
});
