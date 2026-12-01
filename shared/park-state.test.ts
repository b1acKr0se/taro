import { describe, expect, it } from "vitest";

import { isParked } from "./park-state";
import { pauseView } from "./pause";

const PARKED = "HOLD 2026-11-01T10:00Z — parked by the user; resume from the latest HANDOFF";
const OLD_WORDS = "HOLD 2026-10-14T17:47Z — paused by the user to unblock the cutover; resume with a fresh owner";
const AWAITING = "HOLD 2026-11-01T10:00Z — parked by the user while awaiting acceptance: Resume brings the Accept card back";

describe("isParked agrees with Paseo's pauseView", () => {
  const cases: Array<[string, string | null, string]> = [
    ["no notes", null, "Planning"],
    ["a park", PARKED, "Planning"],
    ["a park in the older words", OLD_WORDS, "Planning"],
    ["a park then a release", `${PARKED}\n\nRELEASE 2026-11-02T10:00Z — resumed by the user`, "Planning"],
    ["a park being asked for", "PAUSE-REQUESTED 2026-11-01T09:00Z", "Planning"],
    ["a manager's own hold", "HOLD 2026-11-01T10:00Z — waiting on a dependency", "Queued"],
    ["a park while awaiting acceptance", AWAITING, "Awaiting acceptance"],
    ["that park, then changes requested", `${AWAITING}\n\nCHANGES-REQUESTED 2026-11-02T10:00Z`, "Awaiting acceptance"],
  ];
  for (const [name, notes, status] of cases) {
    for (const ownerAlive of [false, true]) {
      it(`${name}, owner ${ownerAlive ? "alive" : "gone"}`, () => {
        expect(isParked(notes, ownerAlive, status)).toBe(pauseView(notes, ownerAlive, status)?.state === "paused");
      });
    }
  }
});
