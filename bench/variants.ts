/** Instruction variants only touch an isolated plugin copy, never the source checkout. */
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertSafeHome } from "./safety.ts";

export type Variant = "current" | "lean";
export interface InstructionManifest {
  variant: Variant;
  digest: string;
  changed: string[];
  pages: Record<string, { digest: string; words: number; text: string }>;
}
const hash = (text: string): string => createHash("sha256").update(text).digest("hex");
const LEAN_PAGES = ["roles/owner.md", "roles/implementer.md", "roles/researcher.md"];

export function parseVariant(value: string): Variant {
  if (value !== "current" && value !== "lean") throw new Error(`unknown instruction variant: ${value}`);
  return value;
}

export function applyVariant(copy: string, variant: Variant, overlay?: Record<string, string>): InstructionManifest {
  assertSafeHome(copy);
  assertSafeHome(realpathSync(copy));
  const replacements = variant === "current" ? {} : overlay ?? Object.fromEntries(LEAN_PAGES.map((page) => [
    `skill/${page}`, readFileSync(fileURLToPath(new URL(`./variants/lean/${page}`, import.meta.url)), "utf8"),
  ]));
  for (const page of Object.keys(replacements)) {
    if (!/^skill\/(roles|levels|phases)\/[a-z-]+\.md$/.test(page)) throw new Error(`invalid overlay page: ${page}`);
    const target = join(copy, page);
    if (!lstatSync(target).isFile() || realpathSync(target) !== target) throw new Error(`overlay target must be a regular file: ${page}`);
  }
  for (const [page, text] of Object.entries(replacements)) writeFileSync(join(copy, page), text);
  const pages: InstructionManifest["pages"] = {};
  const visit = (relative: string): void => {
    for (const entry of readdirSync(join(copy, relative), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const page = `${relative}/${entry.name}`;
      if (entry.isDirectory()) visit(page);
      else if (entry.isFile() && entry.name.endsWith(".md")) {
        const text = readFileSync(join(copy, page), "utf8");
        pages[page] = { digest: hash(text), words: text.trim().split(/\s+/).filter(Boolean).length, text };
      }
    }
  };
  visit("skill");
  visit("templates");
  return { variant, digest: hash(JSON.stringify(pages)), changed: Object.keys(replacements).sort(), pages };
}
