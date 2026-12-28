/** The order of the project tabs: newest on the left until the user drags, then the order they left. */

export interface OrderedProject {
  name: string;
  /** When the project's folder was made, in ms; 0 when unknown. */
  createdMs: number;
}

/**
 * The saved order first, but a project it does not name (made since the user last dragged) goes to the
 * left, newest first, so a new project is where the user looks. A saved name with no project is dropped.
 */
export function orderProjects<Project extends OrderedProject>(projects: readonly Project[], saved: readonly string[]): Project[] {
  const rank = new Map<string, number>();
  saved.forEach((name, index) => {
    if (!rank.has(name)) rank.set(name, index);
  });
  const unsaved = projects
    .filter((project) => !rank.has(project.name))
    .sort((left, right) => right.createdMs - left.createdMs || left.name.localeCompare(right.name));
  const kept = projects.filter((project) => rank.has(project.name)).sort((left, right) => (rank.get(left.name) ?? 0) - (rank.get(right.name) ?? 0));
  return [...unsaved, ...kept];
}

/** Moves `name` to `index` among `names`; an unknown name or a no-op returns the list unchanged. */
export function moveProject(names: readonly string[], name: string, index: number): string[] {
  const from = names.indexOf(name);
  if (from === -1) return [...names];
  const without = names.filter((_, position) => position !== from);
  const target = Math.max(0, Math.min(without.length, index));
  return [...without.slice(0, target), name, ...without.slice(target)];
}

export interface TabSlot {
  name: string;
  x: number;
  width: number;
}

/**
 * Where a dragged tab lands: its centre, moved by `shift`, is compared with the other tabs' centres,
 * and the index is how many of them lie to its left. `slots` are in the order shown.
 */
export function dropIndex(slots: readonly TabSlot[], name: string, shift: number): number {
  const dragged = slots.find((slot) => slot.name === name);
  if (dragged === undefined) return 0;
  const centre = dragged.x + dragged.width / 2 + shift;
  return slots.filter((slot) => slot.name !== name && slot.x + slot.width / 2 < centre).length;
}

/**
 * A dragged order names only the visible tabs. The full order keeps each hidden project in its slot and
 * fills the other slots, in turn, with the dragged names, so showing a hidden project puts it back.
 */
export function mergeVisibleOrder(full: readonly string[], hidden: ReadonlySet<string>, visible: readonly string[]): string[] {
  const dragged = [...new Set(visible)].filter((name) => !hidden.has(name));
  const known = new Set(full);
  const queue = [...dragged.filter((name) => known.has(name)), ...full.filter((name) => !hidden.has(name) && !dragged.includes(name))];
  const merged = full.map((name) => (hidden.has(name) ? name : (queue.shift() ?? name)));
  // A dragged name the full order does not know (made since) goes on the end rather than being lost.
  return [...merged, ...queue];
}
