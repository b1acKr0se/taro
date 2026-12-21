/** Signals stop work, but must never cancel the commands that account for and clean up that work. */
export function runLifecycle(cancel: () => void, reset: () => void, log: (line: string) => void): {
  interrupted: () => boolean;
  signal: (name: string, kind?: "operator" | "error") => void;
  checkpoint: () => void;
  finalize: () => void;
} {
  let interrupted = false;
  let finalizing = false;
  let failure: string | null = null;
  return {
    interrupted: () => interrupted,
    signal(name, kind = "operator") {
      if (finalizing || interrupted || failure !== null) return;
      if (kind === "error") failure = name;
      else interrupted = true;
      log(`${name}: stopping this attempt`);
      cancel();
    },
    checkpoint() { if (failure !== null) throw new Error(failure); if (interrupted) throw new Error("run interrupted"); },
    finalize() { finalizing = true; reset(); },
  };
}
