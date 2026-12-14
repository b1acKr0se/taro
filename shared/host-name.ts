/** A host's one name: the `host-name` setting when set, else the machine's hostname in lowercase up to its first dot. Pure. */

export function hostName(hostname: string, setting: string | null): string {
  const chosen = setting?.trim() ?? "";
  if (chosen !== "") return chosen;
  return (hostname.split(".")[0] ?? hostname).toLowerCase();
}

/** Whether a recorded host is this one: its name, or the raw hostname older EXECUTION records carry. */
export function sameHost(recorded: string, thisHost: string, rawHostname: string): boolean {
  return recorded === thisHost || recorded === rawHostname || recorded.toLowerCase() === thisHost;
}

const HOST_LABEL = /^host-(.+)$/;

/** The other host a ticket's `host-<name>` label names, or null when it names none or this one. */
export function needsOtherHost(labels: readonly string[], thisHost: string): string | null {
  for (const label of labels) {
    const name = HOST_LABEL.exec(label)?.[1];
    if (name !== undefined && name !== thisHost) return name;
  }
  return null;
}
