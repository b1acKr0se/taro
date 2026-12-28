/** The optional `host-name` key of `host.json` in the Taro home: this machine's name when its hostname is not a good one. */
import { hostname } from "node:os";
import { join } from "node:path";

import { hostName } from "../shared/host-name";
import { readJsonIfPresent } from "./files";
import { taroHome } from "./projects";

export async function readHostSetting(homePath: string): Promise<string | null> {
  try {
    const value = await readJsonIfPresent(join(homePath, "host.json"));
    const name = typeof value === "object" && value !== null ? (value as Record<string, unknown>)["host-name"] : undefined;
    return typeof name === "string" && name.trim() !== "" ? name.trim() : null;
  } catch {
    return null;
  }
}

/** This host's name for labels and EXECUTION records; a home or setting that cannot be read leaves the hostname's own. */
export async function thisHostName(): Promise<string> {
  let setting: string | null = null;
  try {
    setting = await readHostSetting(await taroHome());
  } catch {
    // No readable home: fall back to the hostname.
  }
  return hostName(hostname(), setting);
}
