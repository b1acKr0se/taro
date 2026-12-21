/** Signals stop work, but must never cancel the commands that account for and clean up that work. */
export function runLifecycle(cancel: () => void, reset: () => void, log: (line: string) => void): {
  interrupted: () => boolean;
  signal: (name: string) => void;
  checkpoint: () => void;
  finalize: () => void;
} {
  let interrupted = false;
  let finalizing = false;
  return {
    interrupted: () => interrupted,
    signal(name) {
      if (finalizing || interrupted) return;
      interrupted = true;
      log(`${name}: stopping this attempt`);
      cancel();
    },
    checkpoint() { if (interrupted) throw new Error("run interrupted"); },
    finalize() { finalizing = true; reset(); },
  };
}
