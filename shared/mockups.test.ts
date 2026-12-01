import { describe, expect, it } from "vitest";

import { judgeMockups, parseMockups } from "./mockups";
import { parsePlan } from "./plan";

const plan = (mockups: string | null) => parsePlan(`## Goal\nG\n${mockups === null ? "" : `## Mockups\n${mockups}\n`}## Size\nS`);
const folder = "/data/evidence/TR-1";

describe("parseMockups", () => {
  it("has no section for a plan without one, or no plan", () => {
    expect(parseMockups(plan(null)).section).toBeNull();
    expect(parseMockups(null).section).toBeNull();
  });

  it("reads file — description lines, with backticks and other separators", () => {
    const parsed = parseMockups(plan("- mockup-board-phone.png — the board gains a badge\n- `mockup-board-desktop.png` - same on desktop\n- mockup-x.png"));
    expect(parsed.section).toEqual({
      images: [
        { file: "mockup-board-phone.png", description: "the board gains a badge" },
        { file: "mockup-board-desktop.png", description: "same on desktop" },
        { file: "mockup-x.png", description: "" },
      ],
      none: null,
    });
  });

  it("reads none with its reason, in any case, as bullet or prose", () => {
    expect(parseMockups(plan("- none — skill text only")).section).toEqual({ images: [], none: "skill text only" });
    expect(parseMockups(plan("None — server only")).section).toEqual({ images: [], none: "server only" });
    expect(parseMockups(plan("- NONE")).section).toEqual({ images: [], none: "" });
  });
});

describe("judgeMockups", () => {
  const files = new Set(["a-phone.png", "a-desktop.png"]);

  it("asks for nothing when the plan has no section, an empty one or a bare none", () => {
    expect(judgeMockups(plan(null), files, folder).missing).toEqual([]);
    expect(judgeMockups(null, files, folder).missing).toEqual([]);
    expect(judgeMockups(plan(""), files, folder).missing).toEqual([]);
    expect(judgeMockups(plan("- none"), files, folder).missing).toEqual([]);
  });

  it("accepts images that exist with a description, and none with a reason", () => {
    const judged = judgeMockups(plan("- a-phone.png — one\n- a-desktop.png — two"), files, folder);
    expect(judged.missing).toEqual([]);
    expect(judged.images.map((image) => image.path)).toEqual([`${folder}/a-phone.png`, `${folder}/a-desktop.png`]);
    expect(judgeMockups(plan("- none — wording only"), files, folder)).toMatchObject({ missing: [], none: "wording only" });
  });

  it("refuses a missing file, no description and a path", () => {
    expect(judgeMockups(plan("- gone.png — x"), files, folder).missing).toEqual(["mockup file gone.png in the evidence folder"]);
    expect(judgeMockups(plan("- a-phone.png"), files, folder).missing).toEqual(["a description for mockup a-phone.png"]);
    const escaping = judgeMockups(plan("- ../a-phone.png — x"), files, folder);
    expect(escaping.missing).toEqual(["a plain file name for mockup ../a-phone.png (no folders)"]);
    expect(escaping.images[0]?.path).toBe("");
  });
});

// A plan as a page (TR-311): each screen of What you'll see lists the images of its states.
describe("mockups under the screens of What you'll see", () => {
  const page = (see: string, mockups = "") => parsePlan(`## Goal\nG\n## What you'll see\n${see}\n${mockups}## Size\nS`);
  const files = new Set(["board-before.png", "board-after.png"]);

  it("reads every screen's images, in order, as the plan's mockups", () => {
    const parsed = parseMockups(page("- top.png — above the screens\n### The board\nText.\n- board-before.png — Today\n- board-after.png — After\n### A phone\n- phone-after.png — After"));
    expect(parsed.section?.images.map((image) => image.file)).toEqual(["top.png", "board-before.png", "board-after.png", "phone-after.png"]);
  });

  it("has no section for a plan whose What you'll see names no image", () => {
    expect(parseMockups(page("### The board\nText only.\n- A change")).section).toBeNull();
  });

  it("holds the plan while an image under a screen is missing or has no description", () => {
    const judged = judgeMockups(page("### The board\n- board-before.png — Today\n- board-after.png — After\n- board-list.png — The list\n- board-after.png"), files, folder);
    expect(judged.missing).toEqual(["mockup file board-list.png in the evidence folder", "a description for mockup board-after.png"]);
    expect(judgeMockups(page("### The board\n- board-before.png — Today\n- board-after.png — After"), files, folder).missing).toEqual([]);
  });

  it("reads an older Mockups list after the screens' images", () => {
    const parsed = parseMockups(page("### The board\n- board-after.png — After", "## Mockups\n- old.png — a strip\n"));
    expect(parsed.section?.images.map((image) => image.file)).toEqual(["board-after.png", "old.png"]);
  });
});
