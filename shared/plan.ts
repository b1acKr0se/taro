/**
 * The plan of a scope approval (TR-061), written by owners in the template's sections
 * (`skill/templates/plan.md`). Parsed so the approval card can show the Goal and Summary, the
 * choices and Size, and the Ticket tab can show the plan as a page, What you'll see screen by screen
 * with each screen's mockups (TR-311); a plan without a Goal section is an older free-form one and
 * stays Markdown.
 */

export type PlanSectionKey = "goal" | "summary" | "choices" | "see" | "mockups" | "outOfScope" | "parts" | "risks" | "proof" | "size";

/** The template's sections in order (Parts and Risks only in a high plan), each with its limit: one line for Goal and Size, none (null) for the bullet sections, which the template guides by what belongs in them. */
export const PLAN_SECTIONS: readonly { key: PlanSectionKey; heading: string; limit: number | null }[] = [
  { key: "goal", heading: "Goal", limit: 1 },
  // Two or three plain sentences under the Goal, which the views draw as the plan's headline (TR-311).
  { key: "summary", heading: "Summary", limit: null },
  // What changes on screen, then the calls behind it (TR-311); an older plan wrote Choices first, and is read in this order too.
  { key: "see", heading: "What you'll see", limit: null },
  { key: "choices", heading: "Choices I made", limit: null },
  // An older plan's list of mockups: a plan now puts each image under its screen in What you'll see (TR-311).
  { key: "mockups", heading: "Mockups", limit: null },
  { key: "outOfScope", heading: "Out of scope", limit: null },
  // A high plan's own two: its children and its risks (TR-263); other levels leave them out.
  { key: "parts", heading: "Parts", limit: null },
  { key: "risks", heading: "Risks", limit: null },
  { key: "proof", heading: "How I'll prove it", limit: null },
  { key: "size", heading: "Size", limit: 1 },
];

/** An image line of a plan, `<file> — <what it shows>`: a mockup (`shared/mockups.ts` checks the file is there). */
export interface PlanImage {
  file: string;
  /** What the image shows; "" when the line has none. */
  description: string;
}

/**
 * A `###` part of a section (TR-311): in What you'll see, one screen or area with its paragraph,
 * its bullets and the mockups of its states, which the views draw under its text.
 */
export interface PlanSubsection {
  title: string;
  prose: string;
  items: string[];
  images: PlanImage[];
}

export interface PlanSection {
  /** The template section it is, or null for one the template does not have. */
  key: PlanSectionKey | null;
  /** The heading as the owner wrote it. */
  heading: string;
  /** The bullets, a wrapped bullet's lines joined. */
  items: string[];
  /** Lines that are not bullets, joined by line breaks. */
  prose: string;
  /** Image lines written as bullets before any `###` part. */
  images: PlanImage[];
  /** Its `###` parts, in order; the lines above the first are the section's own. */
  subsections: PlanSubsection[];
  /** The template's limit, or null for an unknown section. */
  limit: number | null;
  /** How many bullets (or, for Goal and Size, lines) it has past its limit. */
  over: number;
}

/** One "Choices I made" bullet, split at its first dash: the choice and its one-line why. */
export interface PlanChoice {
  choice: string;
  why: string;
}

/**
 * One line of a high plan's Parts: `<child id> — <what it does> — <S|M|L> — depends on: <ids or none>`.
 * The fields after the id may come in any order; the size and the dependencies are found by their form.
 */
export interface PlanPart {
  id: string;
  what: string;
  /** As written, upper case ("XL" included); "" when the line has none. */
  size: string;
  dependsOn: string[];
}

export interface ParsedPlan {
  /** Text before the first heading. */
  intro: string;
  /** The template's sections present, in template order, then unknown ones in the order written. */
  sections: PlanSection[];
  goal: string;
  /** The Summary's text, its lines joined; "" for a plan without one. */
  summary: string;
  choices: PlanChoice[];
  size: string;
  /** A high plan's Parts lines that name a child; empty for any other plan, and for `- none — <why>`. */
  parts: PlanPart[];
  /** Past-limit counts per template section; 0 when within it or missing. */
  over: Record<PlanSectionKey, number>;
}

const HEADING = /^(#{1,3})\s+(.+?)\s*#*\s*$/;
const BULLET = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;
const FENCE = /^\s*(```|~~~)/;
const SUBHEADING = /^###\s+(.+?)\s*#*\s*$/;
const CHOICE_SEPARATOR = / (?:—|–|--|-) /;

function headingKey(heading: string): PlanSectionKey | null {
  const normalized = heading.replace(/[’‘`]/g, "'").replace(/:$/, "").trim().toLowerCase();
  return PLAN_SECTIONS.find((section) => section.heading.toLowerCase() === normalized)?.key ?? null;
}

interface RawSection {
  key: PlanSectionKey | null;
  heading: string;
  lines: string[];
}

const IMAGE_FILE = /\.(?:png|jpe?g|gif|webp)$/i;
const IMAGE_SEPARATOR = / (?:—|–|--|-) /;

/** A bullet that names an image file first (`mockup-board-after-phone.png — what it shows`), or null. */
export function imageLine(item: string): PlanImage | null {
  const separator = IMAGE_SEPARATOR.exec(item);
  const first = (separator === null ? item : item.slice(0, separator.index)).trim().replace(/^`+|`+$/g, "");
  if (!IMAGE_FILE.test(first) || /\s/.test(first)) return null;
  return { file: first, description: separator === null ? "" : item.slice(separator.index + separator[0].length).trim() };
}

/** Bullets and prose of some lines: an indented line under a bullet wraps it. */
function linesFrom(lines: readonly string[]): { items: string[]; prose: string[] } {
  const items: string[] = [];
  const prose: string[] = [];
  let lastWasBullet = false;
  lines.forEach((line) => {
    if (line.trim() === "") {
      lastWasBullet = false;
      return;
    }
    const bullet = BULLET.exec(line);
    if (bullet !== null) {
      items.push((bullet[1] ?? "").trim());
      lastWasBullet = true;
    } else if (lastWasBullet && /^\s+/.test(line)) {
      items[items.length - 1] = `${items[items.length - 1] ?? ""} ${line.trim()}`;
    } else {
      prose.push(line.trim());
      lastWasBullet = false;
    }
  });
  return { items, prose };
}

/** Image lines apart from the other bullets. */
function splitImages(items: readonly string[]): { items: string[]; images: PlanImage[] } {
  const images: PlanImage[] = [];
  const rest: string[] = [];
  items.forEach((item) => {
    const image = imageLine(item);
    if (image === null) rest.push(item);
    else images.push(image);
  });
  return { items: rest, images };
}

function sectionFrom(raw: RawSection): PlanSection {
  // A `###` line (outside a fence) opens a part; the lines above the first are the section's own.
  const own: string[] = [];
  const parts: { title: string; lines: string[] }[] = [];
  let inFence = false;
  raw.lines.forEach((line) => {
    if (FENCE.test(line)) inFence = !inFence;
    const part = inFence ? null : SUBHEADING.exec(line);
    if (part !== null) parts.push({ title: (part[1] ?? "").trim(), lines: [] });
    else (parts[parts.length - 1]?.lines ?? own).push(line);
  });
  const { items: ownItems, prose } = linesFrom(own);
  // Image lines are mockups only in What you'll see; elsewhere (an older Mockups list included) they stay bullets.
  const shown = raw.key === "see" ? splitImages(ownItems) : { items: ownItems, images: [] };
  const subsections = parts.map((part) => {
    const lines = linesFrom(part.lines);
    const split = splitImages(lines.items);
    return { title: part.title, prose: lines.prose.join("\n"), items: split.items, images: split.images };
  });
  const limit = raw.key === null ? null : PLAN_SECTIONS.find((section) => section.key === raw.key)?.limit ?? null;
  const oneLine = raw.key === "goal" || raw.key === "size";
  const count = oneLine ? prose.length + shown.items.length : shown.items.length;
  return { key: raw.key, heading: raw.heading, items: shown.items, prose: prose.join("\n"), images: shown.images, subsections, limit, over: limit === null ? 0 : Math.max(0, count - limit) };
}

/** A one-line section's text: its prose, or its bullets when it was written as a list. */
function lineOf(section: PlanSection | undefined): string {
  if (section === undefined) return "";
  return [section.prose.replace(/\n/g, " "), ...section.items].filter((part) => part !== "").join(" ");
}

export function splitChoice(item: string): PlanChoice {
  const match = CHOICE_SEPARATOR.exec(item);
  if (match === null) return { choice: item.trim(), why: "" };
  return { choice: item.slice(0, match.index).trim(), why: item.slice(match.index + match[0].length).trim() };
}

const CHOICE_DEFAULT = /^default:\s*/i;

/**
 * A high plan's default for a choice (`<decision> — default: <what I chose> — <why>`): what the user
 * approves unless they flip it, shown on the short card without the why. Empty for any other choice.
 */
export function choiceDefault(choice: PlanChoice): string {
  if (!CHOICE_DEFAULT.test(choice.why)) return "";
  const rest = choice.why.replace(CHOICE_DEFAULT, "");
  const separator = CHOICE_SEPARATOR.exec(rest);
  return (separator === null ? rest : rest.slice(0, separator.index)).trim();
}

const PART_ID = /^[`*]*([A-Za-z][A-Za-z0-9]*-\d+(?:\.\d+)*)[`*]*:?/;
const PART_SEPARATOR = / (?:—|–|--|-) /;
const PART_SIZE = /^(?:size:?\s*)?(XXS|XS|S|M|L|XL|XXL)$/i;
const PART_DEPENDS = /^depends? on:?\s*/i;
const TICKET_ID = /[A-Za-z][A-Za-z0-9]*-\d+(?:\.\d+)*/g;

/** A Parts bullet read as a child, or null for a line that names none (`none — <why>`, prose). */
export function parsePart(item: string): PlanPart | null {
  const id = PART_ID.exec(item.trim());
  if (id === null) return null;
  const fields = item.trim().slice(id[0].length).split(PART_SEPARATOR).map((field) => field.trim()).filter((field) => field !== "");
  let size = "";
  let dependsOn: string[] = [];
  const what: string[] = [];
  fields.forEach((field) => {
    const sized = PART_SIZE.exec(field.replace(/[`*.]/g, ""));
    if (sized !== null && size === "") size = (sized[1] ?? "").toUpperCase();
    else if (PART_DEPENDS.test(field)) dependsOn = [...field.replace(PART_DEPENDS, "").matchAll(TICKET_ID)].map((match) => match[0]);
    else what.push(field);
  });
  return { id: id[1] ?? "", what: what.join(" — "), size, dependsOn };
}

/** The plan's sections, or null when it has no Goal section (no plan, or an older free-form one). */
export function parsePlan(markdown: string | null): ParsedPlan | null {
  if (markdown === null || markdown.trim() === "") return null;
  const raws: RawSection[] = [];
  const intro: string[] = [];
  let inFence = false;
  markdown
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .forEach((line) => {
      if (FENCE.test(line)) inFence = !inFence;
      const heading = inFence ? null : HEADING.exec(line);
      const current = raws[raws.length - 1];
      const text = (heading?.[2] ?? "").trim();
      // A `###` heading the template does not have is a screen of What you'll see; anywhere else it is a
      // section of its own, so choices grouped under one still show on the page and the card.
      const part = heading !== null && (heading[1] ?? "") === "###" && headingKey(text) === null && current?.key === "see";
      if (heading !== null && !part) {
        raws.push({ key: headingKey(text), heading: text, lines: [] });
        return;
      }
      if (current === undefined) intro.push(line);
      else current.lines.push(line);
    });
  // A repeated template heading adds to the first one.
  const merged: RawSection[] = [];
  raws.forEach((raw) => {
    const earlier = raw.key === null ? undefined : merged.find((each) => each.key === raw.key);
    if (earlier === undefined) merged.push({ ...raw, lines: [...raw.lines] });
    else earlier.lines.push("", ...raw.lines);
  });
  const sections = merged.map(sectionFrom);
  const byKey = (key: PlanSectionKey) => sections.find((section) => section.key === key);
  const goal = byKey("goal");
  if (goal === undefined) return null;
  const known = PLAN_SECTIONS.flatMap((template) => {
    const section = byKey(template.key);
    return section === undefined ? [] : [section];
  });
  const over = Object.fromEntries(PLAN_SECTIONS.map((template) => [template.key, byKey(template.key)?.over ?? 0])) as Record<PlanSectionKey, number>;
  return {
    intro: intro.join("\n").trim(),
    sections: [...known, ...sections.filter((section) => section.key === null)],
    goal: lineOf(goal),
    summary: lineOf(byKey("summary")),
    choices: (byKey("choices")?.items ?? []).map(splitChoice),
    size: lineOf(byKey("size")),
    parts: (byKey("parts")?.items ?? []).flatMap((item) => {
      const part = parsePart(item);
      return part === null ? [] : [part];
    }),
    over,
  };
}
