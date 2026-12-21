/** Permission and effort settings used by the benchmark, identical across instruction arms. */
export function launchSettings(model: string, thinking: string): { mode: string; thinking: string; args: string[] } {
  const provider = model.split("/")[0];
  const mode = provider === "claude" ? "bypassPermissions" : provider === "codex" ? "full-access" : null;
  if (mode === null) throw new Error(`unsupported benchmark provider: ${provider}`);
  return { mode, thinking, args: ["--mode", mode, ...(thinking === "" ? [] : ["--thinking", thinking])] };
}
