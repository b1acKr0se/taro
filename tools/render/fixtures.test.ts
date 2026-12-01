import { describe, expect, it } from "vitest";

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
});
