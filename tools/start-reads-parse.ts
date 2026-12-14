// Parses the sentence a role page opens with, "Before your first command read only <pages>;", into the
// pages the role reads at start. Plain TypeScript (erasable syntax, no imports): the word-budget test
// and tools/start-reads.ts both use it, so the measure and the budget cannot drift apart.

/** The role pages, and the page each starts with (a page without the sentence has none yet). */
export const ROLES = ["manager", "owner", "implementer", "reviewer", "researcher"];

/**
 * The pages a role page names before its first command, relative to `skill/`, or undefined when the page
 * has no such sentence. "this page" is the role page itself; `SKILL.md` and backticked `*.md` paths count.
 */
export function startPages(role: string, text: string): string[] | undefined {
  const sentence = /Before your first command read only ([^;]+);/.exec(text)?.[1];
  if (sentence === undefined) return undefined;
  const pages = [...sentence.matchAll(/`([A-Za-z/_-]+\.md)`|\b(SKILL\.md)\b|\b(this page)\b/g)].map((match) =>
    match[3] !== undefined ? `roles/${role}.md` : (match[1] ?? match[2] ?? ""),
  );
  return pages;
}
