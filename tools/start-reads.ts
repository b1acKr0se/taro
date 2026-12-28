// Words each Taro role reads before its first command and at each step, before (a git ref, default
// main) and after (this checkout): node tools/start-reads.ts [--role <name>] [--ref <git ref>]
// Plain Node with type stripping, no npm imports. "start" is the pages the role page's
// "Before your first command read only …;" sentence names; a page without the sentence is measured
// as SKILL.md, the role page, shell.md and formats.md (what every role read before the sentence existed),
// and the manager as that plus the references its page names, at the same time.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROLES, startPages } from "./start-reads-parse.ts";

const ROOT = join(import.meta.dirname, "..");
const SKILL = join(ROOT, "skill");

function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => word !== "").length;
}

/** A page's text at a git ref, or undefined when it did not exist there; `undefined` ref = this checkout. */
function pageText(page: string, ref: string | undefined): string | undefined {
  if (ref === undefined) return existsSync(join(SKILL, page)) ? readFileSync(join(SKILL, page), "utf8") : undefined;
  try {
    return execFileSync("git", ["-C", ROOT, "show", `${ref}:skill/${page}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return undefined;
  }
}

function pageWords(page: string, ref: string | undefined): number {
  const text = pageText(page, ref);
  return text === undefined ? 0 : countWords(text);
}

const FALLBACK = (role: string): string[] => {
  const base = ["SKILL.md", `roles/${role}.md`, "reference/shell.md", "reference/formats.md"];
  return role === "manager" ? [...base, "reference/tickets.md", "reference/paseo.md", "reference/model-tiers.md", "templates/brief.md"] : base;
};

export function startOf(role: string, ref: string | undefined): string[] {
  const text = pageText(`roles/${role}.md`, ref);
  return (text === undefined ? undefined : startPages(role, text)) ?? FALLBACK(role);
}

function pagesIn(directory: string, ref: string | undefined): string[] {
  const names = new Set<string>();
  if (ref === undefined) {
    for (const name of readdirSync(join(SKILL, directory))) names.add(name);
  } else {
    const listing = execFileSync("git", ["-C", ROOT, "ls-tree", "--name-only", `${ref}:skill/${directory}`], { encoding: "utf8" });
    for (const name of listing.split("\n")) if (name !== "") names.add(name);
  }
  return [...names].filter((name) => name.endsWith(".md")).map((name) => `${directory}/${name}`);
}

function arrow(before: number, after: number): string {
  return `${before} → ${after}`;
}

function main(argv: string[]): number {
  const roleIndex = argv.indexOf("--role");
  const refIndex = argv.indexOf("--ref");
  const only = roleIndex >= 0 ? argv[roleIndex + 1] : undefined;
  const ref = refIndex >= 0 ? (argv[refIndex + 1] ?? "main") : "main";
  if (only !== undefined && !ROLES.includes(only)) {
    console.log(`unknown role: ${only}`);
    return 1;
  }
  try {
    execFileSync("git", ["-C", ROOT, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`], { stdio: "ignore" });
  } catch {
    console.log(`unknown git ref: ${ref}`);
    return 1;
  }
  const lines: string[] = [];
  const sum = (pages: string[], at: string | undefined) => pages.reduce((total, page) => total + pageWords(page, at), 0);
  for (const role of ROLES.filter((name) => only === undefined || name === only)) {
    lines.push(`${role}  start  ${arrow(sum(startOf(role, ref), ref), sum(startOf(role, undefined), undefined))}`);
  }
  const stepPages = [...pagesIn("levels", undefined), ...pagesIn("phases", undefined), ...pagesIn("reference", undefined)];
  const before = [...pagesIn("levels", ref), ...pagesIn("phases", ref), ...pagesIn("reference", ref)];
  for (const page of [...new Set([...stepPages, ...before])].sort()) {
    const [kind, name] = page.replace(/\.md$/, "").split("/");
    const label = kind === "reference" ? `page ${name}` : `${kind === "levels" ? "level" : "phase"} ${name}`;
    lines.push(`${only ?? "steps"}  ${label}  ${arrow(pageWords(page, ref), pageWords(page, undefined))}`);
  }
  console.log(lines.join("\n"));
  return 0;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
