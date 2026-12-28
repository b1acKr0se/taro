/** The projects the user hid from the tabs (`<taro home>/hidden-projects.json`); their tracker, tickets and agents are untouched. */
import { join } from "node:path";
import { z } from "zod";

import { readJsonIfPresent, writeJsonAtomically } from "./files";
import { taroHome } from "./projects";
import { serialized } from "./serialize";

const HiddenSchema = z.array(z.string());

async function hiddenFile(): Promise<string> {
  return join(await taroHome(), "hidden-projects.json");
}

export async function hiddenProjects(): Promise<ReadonlySet<string>> {
  try {
    return new Set(HiddenSchema.parse(await readJsonIfPresent(await hiddenFile())));
  } catch {
    // Null (no file yet) or a damaged file: nothing hidden, never an error on the project list.
    return new Set();
  }
}

export async function setProjectHidden(project: string, hidden: boolean): Promise<void> {
  const file = await hiddenFile();
  await serialized(file, async () => {
    const names = new Set(await hiddenProjects());
    if (hidden) names.add(project);
    else names.delete(project);
    await writeJsonAtomically(file, [...names]);
  });
}
