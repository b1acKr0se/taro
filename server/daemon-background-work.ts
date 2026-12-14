/**
 * An agent's running background work, asked of the daemon over its websocket as `daemon-cancel.ts`
 * speaks it: `agent.background_work.list.request`, answered by `agent.background_work.list.response`.
 * The plugin SDK carries neither the list nor a call for it, and both messages are Paseo's,
 * undocumented: a daemon that cannot be reached or does not answer as expected throws
 * `DirectCancelUnavailable` with the reason, and the caller reads the agent's timeline instead. A
 * daemon that answers with an error (no inventory for the agent: after its restart, or before the
 * provider reported any) has said nothing runs, so that is an empty list, not a reason to guess.
 */
import { randomUUID } from "node:crypto";

import type { BackgroundWorkItem } from "../shared/background-work";
import { daemonEndpoint, DirectCancelUnavailable, openNodeSocket, sessionMessage, type DaemonSocket } from "./daemon-cancel";

export interface BackgroundWorkOptions {
  /** The daemon's home, holding `paseo.pid` and `local-credential`. */
  home: string;
  /** Opens a socket; null when the runtime has none. */
  open?: (url: string) => DaemonSocket | null;
  /** For connecting and for each answer. */
  timeoutMs?: number;
}

const TIMEOUT_MS = 3_000;
const CLIENT_ID = `taro-plugin-work-${randomUUID()}`;

function itemsOf(value: unknown): BackgroundWorkItem[] {
  if (!Array.isArray(value)) throw new DirectCancelUnavailable("the daemon's background work list is not a list");
  return value.flatMap((entry: unknown): BackgroundWorkItem[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const id: unknown = Reflect.get(entry, "id");
    const kind: unknown = Reflect.get(entry, "kind");
    const startedAt: unknown = Reflect.get(entry, "startedAt");
    if (typeof id !== "string" || typeof kind !== "string" || typeof startedAt !== "string") return [];
    const description: unknown = Reflect.get(entry, "description");
    const command: unknown = Reflect.get(entry, "command");
    return [{ id, kind, startedAt, description: typeof description === "string" ? description : null, ...(typeof command === "string" ? { command } : {}) }];
  });
}

/** The agent's background work now; throws `DirectCancelUnavailable` when the daemon cannot say. */
export async function readBackgroundWork(agentId: string, options: BackgroundWorkOptions): Promise<BackgroundWorkItem[]> {
  const { url, token } = await daemonEndpoint(options.home);
  const socket = (options.open ?? openNodeSocket)(url);
  if (socket === null) throw new DirectCancelUnavailable("this Node has no WebSocket");
  const requestId = `taro-work-${randomUUID()}`;

  return new Promise<BackgroundWorkItem[]>((resolve, reject) => {
    let settled = false;
    let sent = false;
    const timer = setTimeout(() => finish(new DirectCancelUnavailable("the daemon did not answer in time")), options.timeoutMs ?? TIMEOUT_MS);

    function finish(outcome: Error | BackgroundWorkItem[]): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        socket?.close();
      } catch {
        // Already closed.
      }
      if (outcome instanceof Error) reject(outcome);
      else resolve(outcome);
    }

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: "hello", clientId: CLIENT_ID, clientType: "cli", protocolVersion: 1, auth: { kind: "localCredential", token } }));
    };
    socket.onmessage = (event) => {
      const message = sessionMessage(event.data);
      if (message === null) return;
      const payload = typeof message.payload === "object" && message.payload !== null ? message.payload : {};
      if (!sent && message.type === "status" && Reflect.get(payload, "status") === "server_info") {
        sent = true;
        socket.send(JSON.stringify({ type: "session", message: { type: "agent.background_work.list.request", agentId, requestId } }));
        return;
      }
      if (message.type !== "agent.background_work.list.response" || Reflect.get(payload, "requestId") !== requestId) return;
      const error: unknown = Reflect.get(payload, "error");
      if (typeof error === "string" && error.trim() !== "") {
        finish([]);
        return;
      }
      try {
        finish(itemsOf(Reflect.get(payload, "items")));
      } catch (problem) {
        finish(problem instanceof Error ? problem : new DirectCancelUnavailable(String(problem)));
      }
    };
    socket.onerror = () => finish(new DirectCancelUnavailable("the websocket failed"));
    socket.onclose = () => finish(new DirectCancelUnavailable("the daemon closed the websocket before answering"));
  });
}
