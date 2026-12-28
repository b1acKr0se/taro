import { describe, expect, it } from "vitest";

import { FIXTURES as BOARDS } from "./fixtures/board";
import { mayBuildBeforePlan } from "../../shared/no-plan";
import { parsePlan } from "../../shared/plan";
import { planChanges } from "../../shared/plan-changes";
import { PLANS, decision, delivered, detail } from "./fixtures/plan";
import { FIXTURES } from "./fixtures/ticket-card";
import { FIXTURE_NAMES } from "./registry";

describe("render fixtures", () => {
  it("cover each case the harness promises", () => {
    expect(Object.keys(FIXTURES)).toEqual(expect.arrayContaining(["long-title", "many-children", "parked", "running-task", "empty", "error"]));
  });

  it("are listed by the registry the command checks names against", () => {
    expect(FIXTURE_NAMES["ticket-card"]).toEqual(Object.keys(FIXTURES));
  });

  it("each show the case they are named for", () => {
    expect(FIXTURES["long-title"]!.title.length).toBeGreaterThan(120);
    expect(FIXTURES["many-children"]!.children.length).toBeGreaterThan(5);
    expect(FIXTURES.parked!.pause?.state).toBe("paused");
    expect(FIXTURES["running-task"]!.activity).not.toBeNull();
    expect(FIXTURES.empty!.owner).toBeNull();
    expect(FIXTURES.error!.stalledReason).not.toBeNull();
  });

  it("show the owner waiting on its own background command and monitor", () => {
    expect(FIXTURES["waiting-command"]!.backgroundWait?.kind).toBe("command");
    expect(FIXTURES["waiting-monitor"]!.backgroundWait).toMatchObject({ kind: "monitor", more: 1 });
    expect(FIXTURES["waiting-command"]!.owner?.status).toBe("idle");
  });

  it("list the board, plan card and View plan fixtures, each valid through its contract", () => {
    expect(FIXTURE_NAMES.board).toEqual(Object.keys(BOARDS));
    expect(FIXTURE_NAMES["plan-card"]).toEqual(Object.keys(PLANS));
    expect(FIXTURE_NAMES["ticket-view"]).toEqual(Object.keys(PLANS));
    expect(FIXTURE_NAMES["plan-page"]).toEqual(Object.keys(PLANS));
    expect(FIXTURE_NAMES["plan-card-phone"]).toEqual(Object.keys(PLANS));
    expect(FIXTURE_NAMES["accept-card"]).toEqual(Object.keys(PLANS));
    expect(BOARDS.empty!.cards).toEqual([]);
    expect(BOARDS.default!.cards.map((card) => card.column)).toEqual(expect.arrayContaining(["working", "stalled", "queued", "done"]));
    for (const name of Object.keys(PLANS)) expect(detail(name).plan).toContain("## Goal");
    expect(detail("changed-since-last").previousPlan).not.toBeNull();
    expect(decision().id).toBe("scope-approval");
  });

  it("draw a plan card as Taro does: one Approve option, a high plan's own form, no running owner on a stalled card", () => {
    expect(decision().options.map((option) => option.label)).toEqual(["Approve"]);
    const medium = PLANS.default!.plan;
    expect(medium).not.toContain("## Parts");
    expect(medium).not.toMatch(/ — default: /);
    const high = PLANS.long!.plan;
    expect(high).toContain("## Parts");
    expect(high.match(/^- .* — default: /gm)).toHaveLength(4);
    expect(detail("long").labels).toContain("complexity-high");
    // Every "What you'll see" bullet is a change, not a choice with its why.
    const seen = high.split("## What you'll see")[1]!.split("\n## ")[0]!;
    expect(seen).not.toMatch(/ — default: /);
    for (const card of [...BOARDS.default!.cards, FIXTURES.error!].filter((one) => one.stalled)) expect(card.owner?.status).not.toBe("running");
    expect(BOARDS.default!.cards.some((card) => card.column === "needs-you" && card.decisions.length > 0)).toBe(true);
  });

  it("draw a plan as a page: a Summary, screens with one present image per state, a choice the user answered", () => {
    const page = detail("page");
    expect(page.plan).toContain("## Summary");
    expect(page.plan).toMatch(/^### /m);
    expect(page.mockups?.images.map((image) => image.present)).toEqual([true, true, true]);
    expect(page.mockups?.images.every((image) => image.path.startsWith("data:image/svg+xml;base64,"))).toBe(true);
    expect(page.plan).toMatch(/ — your answer\.$/m);
    expect(detail("default").mockups).toBeNull();
  });

  it("mark a page plan asked again: its Summary changed and one screen new since the first", () => {
    const changed = detail("page-changed");
    const previous = parsePlan(changed.previousPlan?.plan ?? null);
    const plan = parsePlan(changed.plan)!;
    const changes = planChanges(previous, plan);
    const index = (key: string) => plan.sections.findIndex((section) => section.key === key);
    expect(changes.sections[index("summary")]?.prose).toBe(true);
    expect(changes.goal).toBe(false);
    expect(changes.sections[index("see")]?.subsections).toEqual([false, true]);
  });

  it("deliver a low ticket at Accept, so the Accept card shows its plan", () => {
    const ticket = delivered("page");
    expect(mayBuildBeforePlan(ticket.labels)).toBe(true);
    expect(ticket.finalSummary).toMatch(/^FINAL /);
    expect(ticket.mockups?.images).toHaveLength(3);
  });
});
