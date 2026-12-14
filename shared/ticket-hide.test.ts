import { describe, expect, it } from "vitest";

import { hideRefusal, isHidden } from "./ticket-hide";

function facts(id: string, overrides: Partial<{ status: string; labels: string[]; parent: string | null; dependsOn: string[] }> = {}) {
  return { id, status: "Cancelled", labels: [], parent: null, dependsOn: [], ...overrides };
}

describe("hideRefusal", () => {
  it("allows a Cancelled ticket nothing shows against", () => {
    expect(hideRefusal(facts("NA-001"), [facts("NA-001"), facts("NA-002", { status: "Queued" })])).toBeNull();
  });

  it("refuses a ticket that is not Cancelled, naming its status", () => {
    expect(hideRefusal(facts("NA-001", { status: "Done" }), [])).toBe("NA-001 is Done: only a Cancelled ticket can be hidden.");
  });

  it("refuses a ticket with a child still showing, but not one whose children are all hidden", () => {
    const parent = facts("NA-001");
    expect(hideRefusal(parent, [parent, facts("NA-001.1", { parent: "NA-001" })])).toMatch(/children showing \(NA-001\.1\)/);
    expect(hideRefusal(parent, [parent, facts("NA-001.1", { parent: "NA-001", labels: ["hidden"] })])).toBeNull();
  });

  it("refuses a ticket a visible ticket depends on, but not a hidden one", () => {
    const target = facts("NA-001");
    expect(hideRefusal(target, [target, facts("NA-002", { status: "Queued", dependsOn: ["NA-001"] })])).toMatch(/depended on by NA-002/);
    expect(hideRefusal(target, [target, facts("NA-002", { dependsOn: ["NA-001"], labels: ["hidden"] })])).toBeNull();
  });
});

describe("isHidden", () => {
  it("reads the hidden label", () => {
    expect(isHidden({ labels: ["x", "hidden"], status: "Cancelled" })).toBe(true);
    expect(isHidden({ labels: ["x"], status: "Cancelled" })).toBe(false);
  });

  it("is false once the ticket leaves Cancelled, whatever label it kept", () => {
    expect(isHidden({ labels: ["hidden"], status: "Queued" })).toBe(false);
  });
});
