/**
 * The one-list route to an EVIDENCE record: an owner lists the screenshots with what each covers
 * and the user's-eyes result, and this writes the `screenshot:`, `coverage:` and `ux:` lines the
 * hand-written record needs, so none is forgotten or refused one at a time. Pure: the command in
 * `server/owner-commands.ts` reads the file and checks the evidence folder.
 */

export interface EvidenceListShot {
  file: string;
  caption: string;
  /** The screen section or state the image shows; images sharing one value share a coverage line. */
  covers: string;
}

export interface EvidenceList {
  /** The user's-eyes result (`ux:`). */
  ux: string;
  /** `review:` outcome; left out when the record before already carries one. */
  review: string | null;
  shots: EvidenceListShot[];
}

/** The list parsed from JSON text, or the reasons it is unusable. */
export function parseEvidenceList(text: string): { list: EvidenceList | null; problems: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { list: null, problems: ["the list is not valid JSON"] };
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { list: null, problems: ["the list must be an object: {ux, review?, shots: [{file, caption, covers}]}"] };
  const record = raw as Record<string, unknown>;
  const problems: string[] = [];
  const word = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
  const ux = word(record.ux);
  if (ux === "") problems.push("ux: the user's-eyes result");
  const review = word(record.review);
  const shots: EvidenceListShot[] = [];
  if (!Array.isArray(record.shots) || record.shots.length === 0) problems.push("shots: at least one {file, caption, covers}");
  else {
    record.shots.forEach((entry, index) => {
      const shot = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
      const file = word(shot.file);
      const caption = word(shot.caption);
      const covers = word(shot.covers);
      if (file === "" || /[\\/]/.test(file) || file.includes("..")) problems.push(`shots[${index}].file: a bare file name`);
      if (caption === "") problems.push(`shots[${index}].caption: what the image shows`);
      if (covers === "") problems.push(`shots[${index}].covers: the section or state it shows`);
      shots.push({ file, caption, covers });
    });
  }
  if (problems.length > 0) return { list: null, problems };
  return { list: { ux, review: review === "" ? null : review, shots }, problems: [] };
}

/** The EVIDENCE record for a list; its check lines come from `taro deliver --evidence-from-checks`. */
export function evidenceRecordFromList(list: EvidenceList, at: string, carriedChecks: { command: string; result: string }[] = []): string {
  const sections = new Map<string, string[]>();
  for (const shot of list.shots) sections.set(shot.covers, [...(sections.get(shot.covers) ?? []), shot.file]);
  return [
    `EVIDENCE ${at} — before FINAL (from the shot list)`,
    ...(list.review === null ? [] : [`review: ${list.review}`]),
    ...carriedChecks.map((check) => `check: ${check.command} — ${check.result}`),
    `ux: ${list.ux}`,
    ...[...sections].map(([section, files]) => `coverage: ${section} — ${files.join(", ")}`),
    ...list.shots.map((shot) => `screenshot: ${shot.file} — ${shot.caption}`),
  ].join("\n");
}
