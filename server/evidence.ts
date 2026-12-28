/**
 * Judges a ticket's EVIDENCE record against the files in its evidence folder
 * (`<plugin data>/evidence/<project>/<TICKET-ID>/`), for the board, the Ticket tab,
 * the Accept guard and the owner's reminder.
 */
import { readdir } from "node:fs/promises";
import { join } from "node:path";

import type { EvidenceView, MockupsView } from "../shared/contracts";
import { judgeMockups, parseMockups } from "../shared/mockups";
import { parsePlan } from "../shared/plan";
import { judgeEvidence, parseEvidence, type ParsedEvidence } from "../shared/evidence";
import type { TicketDetail } from "./tickets";
import { evidenceDirectory } from "./data-dir";

export function projectEvidenceDirectory(project: string): string {
  return join(evidenceDirectory(), project);
}

export function ticketEvidenceDirectory(project: string, ticket: string): string {
  return join(projectEvidenceDirectory(project), ticket);
}

async function filesIn(directory: string): Promise<Set<string>> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  return new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name));
}

type EvidenceTicket = Pick<TicketDetail, "id" | "labels" | "stage" | "status" | "implementationNotes">;

export async function judgeTicketEvidence(project: string, ticket: Omit<EvidenceTicket, "implementationNotes">, parsed: ParsedEvidence | null): Promise<EvidenceView> {
  const folder = parsed?.screenshots.length ? ticketEvidenceDirectory(project, ticket.id) : null;
  const judged = judgeEvidence(parsed, {
    stage: ticket.stage,
    investigation: ticket.labels.includes("investigation"),
    existingFiles: folder === null ? new Set() : await filesIn(folder),
    accepted: ticket.status === "Done",
  });
  return { ...judged, screenshots: judged.screenshots.map((shot) => ({ ...shot, path: join(ticketEvidenceDirectory(project, ticket.id), shot.file) })) };
}

export function ticketEvidence(project: string, ticket: EvidenceTicket): Promise<EvidenceView> {
  return judgeTicketEvidence(project, ticket, parseEvidence(ticket.implementationNotes, ticket.stage));
}

/** Accept uses the same evidence policy as the board and owner reminders. */
export async function requireCompleteEvidence(project: string, ticket: EvidenceTicket): Promise<void> {
  const evidence = await ticketEvidence(project, ticket);
  if (!evidence.complete) throw new Error(`${ticket.id} cannot be accepted yet: the evidence is missing ${evidence.missing.join("; ")}.`);
}

/** The ticket's plan mockups against its evidence folder (TR-235); null when the plan has no Mockups section. */
export async function ticketMockups(project: string, ticket: string, plan: string | null): Promise<MockupsView | null> {
  const parsed = parsePlan(plan);
  if (parseMockups(parsed).section === null) return null;
  const folder = ticketEvidenceDirectory(project, ticket);
  return judgeMockups(parsed, await filesIn(folder), folder);
}

/** What a plan still lacks before its approval may be asked; empty when it may. A plan in no template shape (older, free-form) is not judged. */
export async function mockupsMissing(project: string, ticket: string, plan: string | null): Promise<string[]> {
  const parsed = parsePlan(plan);
  if (parsed === null) return [];
  const folder = ticketEvidenceDirectory(project, ticket);
  return judgeMockups(parsed, await filesIn(folder), folder).missing;
}
