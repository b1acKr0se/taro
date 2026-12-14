/**
 * The mockups of a plan (TR-235): a plan that adds or changes visible UI shows the user what would
 * change before they approve it. Each screen in What you'll see lists its images as `file — what it
 * shows` lines (TR-311); an older plan has a "Mockups" section of such lines, or `none — <why>`. Only a listed image is checked. The files sit in the ticket's evidence
 * folder; whether they exist is told by the caller. Pure.
 */
import { isBareFileName, splitAtSeparator } from "./evidence";
import type { ParsedPlan } from "./plan";

export interface PlanMockup {
  file: string;
  /** What changes on the screen the image shows; "" when the line has none. */
  description: string;
}

export interface ParsedMockups {
  /** Null when the plan has no Mockups section. */
  section: { images: PlanMockup[]; none: string | null } | null;
}

export interface JudgedMockups {
  images: (PlanMockup & { present: boolean; path: string })[];
  /** The reason after `none —`; null when the plan names images or has no section. */
  none: string | null;
  /** What the plan still lacks, in the owner's terms; empty when it may be asked. */
  missing: string[];
}

/**
 * The plan's mockups: the image lines under What you'll see (each screen's states, TR-311), then an
 * older plan's Mockups section, its bullets read as lines (backticks around a file name allowed).
 * Null section when the plan has neither.
 */
export function parseMockups(plan: ParsedPlan | null): ParsedMockups {
  const see = plan?.sections.find((each) => each.key === "see");
  const inline: PlanMockup[] = see === undefined ? [] : [...see.images, ...see.subsections.flatMap((part) => part.images)];
  const section = plan?.sections.find((each) => each.key === "mockups");
  if (section === undefined) return { section: inline.length === 0 ? null : { images: inline, none: null } };
  const lines = [...section.items, ...section.prose.split("\n")].map((line) => line.trim()).filter((line) => line !== "");
  const images: PlanMockup[] = [...inline];
  let none: string | null = null;
  lines.forEach((line) => {
    const [first, rest] = splitAtSeparator(line);
    const file = first.replace(/^`+|`+$/g, "");
    if (file.toLowerCase() === "none") none = rest;
    else if (file !== "") images.push({ file, description: rest });
  });
  return { section: { images, none } };
}

/** The plan's mockups against the files in the ticket's evidence folder (`folder` joins a file name to its path). */
export function judgeMockups(plan: ParsedPlan | null, existingFiles: ReadonlySet<string>, folder: string): JudgedMockups {
  const { section } = parseMockups(plan);
  const images = (section?.images ?? []).map((image) => {
    const usable = isBareFileName(image.file);
    return { ...image, present: usable && existingFiles.has(image.file), path: usable ? `${folder}/${image.file}` : "" };
  });
  const missing: string[] = [];
  images.forEach((image) => {
    if (!isBareFileName(image.file)) missing.push(`a plain file name for mockup ${image.file} (no folders)`);
    else if (!image.present) missing.push(`mockup file ${image.file} in the evidence folder`);
    if (image.description === "") missing.push(`a description for mockup ${image.file}`);
  });
  return { images, none: images.length === 0 ? section?.none ?? null : null, missing };
}
