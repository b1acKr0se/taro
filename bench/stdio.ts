/** Keep accounting and cleanup alive if an interrupted parent has closed the runner's output pipe. */
export function guardStdoutPipe(): void {
  process.stdout.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EPIPE") throw error;
  });
}
