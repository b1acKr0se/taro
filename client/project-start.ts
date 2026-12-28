/**
 * The start question's words and moves, kept apart from React Native so vitest can read them:
 * what each choice says, the input each press sends, and the phone tab a project that asks opens on.
 */
import { NO_MANAGER_RUNNING, type ProjectStage, type ProjectStart } from "../shared/project";
import type { PhoneTab } from "./back-steps";

export const START_TITLE = "How would you like to start?";
export const START_SUBTITLE = "This repository is empty. You can change the stage later in Settings.";
/** The manager reads the saved stage when it starts, even if it changed since the first choice. */
export const TOLD_AT_START: Record<ProjectStage, string> = {
  prototype: "New prototype selected. When the manager starts, you’ll brainstorm the first version together.",
  stable: "New stable project selected. When the manager starts, you’ll discuss what to include in the spec.",
};

export type StartOption = ProjectStage | "existing";

export interface StartChoice {
  choice: StartOption;
  title: string;
  description: string;
}

export const START_CHOICES: readonly StartChoice[] = [
  { choice: "prototype", title: "New prototype", description: "Brainstorm the idea, preview a mockup and build a version you can try. Sensitive work still uses Stable." },
  { choice: "stable", title: "New stable project", description: "Approve a spec and mockups first. Build, test and review each task." },
  { choice: "existing", title: "Existing project", description: "Go straight to the manager and keep the current stage." },
];

/** The `taro.project.start` input a press sends. */
export function startInput(project: string, choice: StartOption): { project: string; choice: ProjectStart; stage?: ProjectStage } {
  return choice === "existing" ? { project, choice } : { project, choice: "new", stage: choice };
}

/** A project that asks opens on its Manager tab, where the question is, whichever tab was last shown. */
export function phoneTabFor(askStart: boolean, tab: PhoneTab): PhoneTab {
  return askStart ? "manager" : tab;
}

/**
 * Whether the no-manager pane says the manager will get the new-project message when it starts: only
 * while that is true, a new project chosen with no ticket yet (`newProjectPending` on the summary).
 */
export function waitsForManager(newProjectPending: boolean, managerRunning: boolean): boolean {
  return newProjectPending && !managerRunning;
}

/** What `taro.project.start` answered. */
export interface StartAnswer {
  told: boolean;
  reason?: string | undefined;
  message?: string | undefined;
}

/**
 * The line kept above the manager's chat after a press: the answer's own words when a running
 * manager could not be told (they say why). None when it was told,
 * for an existing project, or when no manager ran: the no-manager pane says so from the summary,
 * and the manager that starts next gets the message, so a kept line would go stale.
 */
export function startNotice(choice: ProjectStart, answer: StartAnswer): string | null {
  if (answer.told || choice === "existing" || answer.reason === NO_MANAGER_RUNNING) return null;
  return answer.message ?? answer.reason ?? null;
}
