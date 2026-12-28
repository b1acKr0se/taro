/** The skill pages for a brand new project say what the plugin's start and the owners rely on. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SKILL = import.meta.dirname;
const TEMPLATES = join(SKILL, "..", "templates", "messages");

function skill(page: string): string {
  return readFileSync(join(SKILL, page), "utf8");
}
function message(name: string): string {
  return readFileSync(join(TEMPLATES, name), "utf8");
}

describe("the new-project pages", () => {
  it("spec template has every section", () => {
    const spec = skill("templates/spec.md");
    for (const heading of ["## Product", "## Users and flows", "## Design", "## Technical choices", "## Out of scope"]) {
      expect(spec).toContain(heading);
    }
    const task = /## Task <?\w+>? — [^\n]*\n([\s\S]*)$/.exec(spec)?.[1] ?? "";
    for (const field of ["Goal:", "Done when:", "Touches:", "Depends on:"]) expect(task).toContain(field);
  });

  it("shape page rules", () => {
    const page = skill("levels/shape.md");
    expect(page).toMatch(/user's answers/);
    expect(page).toMatch(/real gap/);
    expect(page).toContain("SPEC.md");
    expect(page).toMatch(/independent reviewer/);
    expect(page).toMatch(/up to four questions share it/);
    expect(page).toMatch(/Accept is the plan\s+approval/);
    expect(page).toMatch(/never create child tickets/);
    expect(page).toMatch(/no `complexity-` label/);
  });

  it("details are the Shape owner's call, never asked", () => {
    const page = skill("levels/shape.md");
    expect(page).toMatch(/never a detail they\s+would let you choose: wording, output format, defaults/);
    expect(page).toMatch(/Ask at\s+most one card/);
    expect(skill("templates/shape-ticket.md")).not.toMatch(/Not yet answered/);
    expect(skill("templates/shape-ticket.md")).toMatch(/details \(wording, formats, defaults\) are the owner's call/);
    expect(skill("reference/new-project.md")).toMatch(/never list them as questions/);
  });

  it("a Shape ticket shows the user mockups: two looks when the style is open, every screen at Accept", () => {
    const page = skill("levels/shape.md").replace(/\s+/g, " ");
    expect(page).toContain("A look answer that leaves the style open is one: offer two looks of the main screen as option images");
    expect(page).toContain("each key screen, and the states a flow cannot do without (empty, signed out), on each device the project runs on");
    expect(page).toContain("in each theme the spec has");
    expect(page).toMatch(/HTML and CSS, captured to PNG by a headless browser, never a drawn picture/);
    expect(page).toContain("`design/mockups/` at the project root, named `mockup-<screen>-<state>-<device>.png` (`-dark` added for a second theme), and copy the PNGs into `$TARO_EVIDENCE/<ID>/`");
    expect(page).toContain("built in HTML as step 4 says but kept only in `$TARO_EVIDENCE/<ID>/`");
    expect(page).toContain("A project with no screens has none.");
    expect(page).toContain("List each mockup as an EVIDENCE screenshot captioned with its screen, state and device, with the coverage and `ux:` lines");
    expect(page).toContain("the Accept card shows them");
    expect(page).toMatch(/reads `SPEC.md` and the mockups/);
    const spec = skill("templates/spec.md");
    expect(spec).toContain("`design/mockups/mockup-<screen>-<state>-phone.png`");
    expect(spec).toContain("- Mockups: <the mockups its screens match, shown beside its screenshots, or none>");
    expect(skill("reference/images.md")).toContain("A `shape` ticket's screens, before any code exists | HTML mockups as `levels/shape.md` says, in place of the steps below");
  });

  it("a Shape ticket plans its tasks wide, contracts and fixtures first", () => {
    const page = skill("levels/shape.md").replace(/\s+/g, " ");
    expect(page).toContain("Plan the tasks wide");
    expect(page).toMatch(/Task 1 defines what the others share: data shapes, interfaces, fixtures .* and the shared look/);
    expect(page).toContain("A last task joins the parts and runs every flow end to end.");
    expect(page).toContain("A task depends only on one whose output no fixture can replace");
    expect(page).toContain("The longest chain is four tasks at most.");
    expect(page).toContain("It reports the longest chain and challenges every link a fixture could replace.");
    expect(skill("templates/spec.md")).toContain("- Depends on: <tasks whose output no fixture can replace, or none>");
  });

  it("a spec task builds its screens to their mockups; a different look amends the spec", () => {
    const page = skill("levels/spec-task.md").replace(/\s+/g, " ");
    expect(page).toContain("If your section names Mockups: build those screens to match them");
    expect(page).toContain("a different look is a spec amendment, with the new mockup");
  });

  it("the manager asks for a look the Shape owner can mock up, and starts that owner on a top-tier model", () => {
    const page = skill("reference/new-project.md").replace(/\s+/g, " ");
    expect(page).toContain("look and feel, such as an app or site whose look they like");
    expect(page).toContain("on a top-tier model: its owner makes the mockups");
    expect(skill("templates/shape-ticket.md")).toContain("(top tier: it makes the mockups)");
  });

  it("task page conflict rule", () => {
    const page = skill("levels/spec-task.md");
    expect(page).toMatch(/Only three cases/);
    expect(page).toMatch(/contradicts itself/);
    expect(page).toMatch(/cannot be met as written/);
    expect(page).toMatch(/does not cover/);
    expect(page).toContain("surprise:");
    expect(page).toContain("SPEC-AMENDED");
    expect(page).toMatch(/against the section's Done when/);
    expect(page).toMatch(/does not\s+lint it/);
  });

  it("new-project prompt and page", () => {
    const prompt = message("new-project.md");
    expect(prompt).toContain("{{project}}");
    expect(prompt).toContain("{{skill}}/reference/new-project.md");
    const page = skill("reference/new-project.md");
    expect(page).toContain("What are you building, and who is it for?");
    for (const area of ["what it is and who it is for", "main flows", "look and feel", "platform and technical constraints", "out of scope"]) {
      expect(page).toContain(area);
    }
    expect(page).toMatch(/two to four related questions/);
    expect(page).toContain("`shape`");
    expect(page).toContain("templates/shape-ticket.md");
  });

  it("manager handles shape and feedback", () => {
    const page = skill("reference/manager-cases.md");
    for (const text of ["`shape`", "`spec-task`", "by spec", "SPEC-AMENDED", "not on the base branch", "waits for the user's Accept"]) {
      expect(page).toContain(text);
    }
  });

  it("owner and tickets name the new pages", () => {
    const owner = skill("roles/owner.md");
    // Read in, before the Ask step, so a Shape owner never asks a card its level page forbids.
    expect(owner).toContain("If it is labelled `shape` or `spec-task`: follow `levels/shape.md` or `levels/spec-task.md` in place of steps 3 to 5.");
    expect(skill("reference/tickets.md")).toContain("or any call in a `shape` ticket");
    expect(owner).toContain("levels/shape.md");
    expect(owner).toContain("levels/spec-task.md");
    const tickets = skill("reference/tickets.md");
    for (const text of ["`shape`", "`spec-task`", "SPEC-AMENDED", "by spec", "the user's exact words"]) expect(tickets).toContain(text);
  });

  it("done message covers shape", () => {
    const done = message("after-done.md");
    expect(done).toContain("`shape`");
    expect(done).toContain("reference/manager-cases.md");
  });

  it("step templates name no rating", () => {
    for (const name of ["step-shape.md", "step-spec-task.md"]) {
      expect(existsSync(join(TEMPLATES, name))).toBe(true);
      const text = message(name);
      expect(text).toContain("{{ticket}}");
      expect(text).not.toContain("{{level}}");
      expect(text).not.toMatch(/rated/);
    }
  });
});

describe("the screenshot list", () => {
  it("shows only the fields taro evidence reads, never a capture script's", () => {
    const images = skill("reference/images.md");
    expect(images).not.toContain('"clicks"');
    expect(images).not.toContain('"url"');
    expect(images).toContain("Capture every shot of the list.");
  });
});
