/**
 * How the plan page lays a plan out (TR-311): what the choices table shows in each row, the line
 * above the headline, and how many of a screen's mockups share a row. Pure, so vitest tests it; the
 * drawing is `client/plan-body.tsx`.
 */
import { choiceDefault, type PlanChoice } from "./plan";
import type { Level } from "./ticket-level";

/** One row of the choices table: the call, what was chosen (a high plan's default), why, and whether the user decided it. */
export interface ChoiceRow {
  choice: string;
  /** A high plan's `default: <what I chose>`; "" for any other choice. */
  chosen: string;
  why: string;
  /** The owner marked it as the user's answer ("— your answer"): drawn as a tag, not as text. */
  yourAnswer: boolean;
}

/** "— your answer", "(your answer)" or "your answer." at the end of a text. */
const YOUR_ANSWER = /\s*(?:(?:—|–|--|-)\s*|\(\s*)?your answer\s*\)?[.;]?\s*$/i;
const CHOICE_DEFAULT = /^default:\s*/i;
const SEPARATOR = / (?:—|–|--|-) /;

function withoutYourAnswer(text: string): { text: string; found: boolean } {
  if (!YOUR_ANSWER.test(text)) return { text, found: false };
  return { text: text.replace(YOUR_ANSWER, "").trim(), found: true };
}

export function choiceRow(choice: PlanChoice): ChoiceRow {
  const call = withoutYourAnswer(choice.choice);
  const reason = withoutYourAnswer(choice.why);
  const chosen = choiceDefault({ choice: call.text, why: reason.text });
  let why = reason.text;
  if (chosen !== "") {
    // `default: <what I chose> — <why>`: the why is what follows the default.
    const rest = why.replace(CHOICE_DEFAULT, "");
    const separator = SEPARATOR.exec(rest);
    why = separator === null ? "" : rest.slice(separator.index + separator[0].length).trim();
  }
  return { choice: call.text, chosen, why, yourAnswer: call.found || reason.found };
}

/** The small line above the headline: the ticket and its level ("TR-311 · medium plan"); "Plan" when neither is known. */
export function planEyebrow(ticket: string | null, level: Level | null): string {
  const kind = level === null ? "plan" : `${level} plan`;
  return ticket === null || ticket === "" ? kind.charAt(0).toUpperCase() + kind.slice(1) : `${ticket} · ${kind}`;
}

/** Below this width the page is a phone's: smaller headline, one column, each mockup under the last at full width. */
export const PLAN_WIDE_WIDTH = 600;
/** The narrowest a mockup gets beside another on a wide page before the row wraps. */
export const MOCKUP_MIN_WIDTH = 240;

/**
 * How many of a screen's `count` mockups share a row of `width`, `gap` apart, and how wide each is:
 * one per row on a phone (each state at full width, under the last), side by side on a wide page.
 */
export function mockupColumns(width: number, count: number, gap: number): { columns: number; each: number } {
  if (count <= 0 || width <= 0) return { columns: 1, each: Math.max(0, width) };
  const columns = width < PLAN_WIDE_WIDTH ? 1 : Math.max(1, Math.min(count, Math.floor((width + gap) / (MOCKUP_MIN_WIDTH + gap))));
  return { columns, each: Math.floor((width - gap * (columns - 1)) / columns) };
}

/** A file name that marks the state before the change (`mockup-board-before-desktop.png`). */
const BEFORE = /(?:^|[-_.])before(?:[-_.]|$)/i;

/**
 * The images in the order the short card picks from: a screen's state after the change first, as the
 * card shows one image and the user approves what will be; the rest keep their order.
 */
export function cardImageOrder<Image extends { file: string }>(images: readonly Image[]): Image[] {
  return [...images.filter((image) => !BEFORE.test(image.file)), ...images.filter((image) => BEFORE.test(image.file))];
}
