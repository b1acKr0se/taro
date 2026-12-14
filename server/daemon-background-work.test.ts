/** Reading an agent's background work over the daemon's websocket (TR-306), against a fake socket and a scratch home. */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DirectCancelUnavailable, type DaemonSocket } from "./daemon-cancel";
import { readBackgroundWork } from "./daemon-background-work";

const AGENT = "3f2a9c1d-0000-4000-8000-000000000001";
const TOKEN = "A".repeat(43);

let home = "";
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "taro-daemon-work-"));
  await writeFile(join(home, "paseo.pid"), JSON.stringify({ pid: 1, listen: "127.0.0.1:6767" }));
  await writeFile(join(home, "local-credential"), `${TOKEN}\n`);
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

type FakeSocket = DaemonSocket & { sent: Record<string, unknown>[]; reply(message: unknown): void };

/** A daemon that answers the hello, then the list request with `respond(requestId)`; null answers nothing. */
function daemon(respond: ((requestId: string) => unknown) | null) {
  const sockets: FakeSocket[] = [];
  return {
    sockets,
    open(): DaemonSocket {
      const socket: FakeSocket = {
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
        sent: [],
        send(data) {
          const sent = JSON.parse(data) as { type?: string; message?: { type?: string; requestId?: string } };
          socket.sent.push(sent);
          queueMicrotask(() => {
            if (sent.type === "hello") socket.reply({ type: "status", payload: { status: "server_info" } });
            if (sent.message?.type === "agent.background_work.list.request" && respond !== null) socket.reply(respond(sent.message.requestId ?? ""));
          });
        },
        close() {},
        reply(message) {
          socket.onmessage?.({ data: JSON.stringify({ type: "session", message }) });
        },
      };
      sockets.push(socket);
      queueMicrotask(() => socket.onopen?.());
      return socket;
    },
  };
}

const answer = (requestId: string, items: unknown, error: string | null = null) => ({ type: "agent.background_work.list.response", payload: { requestId, agentId: AGENT, items, error } });

describe("readBackgroundWork", () => {
  it("asks for the agent's list and returns its items", async () => {
    const fake = daemon((requestId) => answer(requestId, [{ id: "b1", kind: "shell", description: "tests", command: "npm test", startedAt: "2026-01-01T11:00:00Z", canStop: true, stopToken: "secret" }]));
    const items = await readBackgroundWork(AGENT, { home, open: fake.open });
    expect(items).toEqual([{ id: "b1", kind: "shell", description: "tests", command: "npm test", startedAt: "2026-01-01T11:00:00Z" }]);
    expect(fake.sockets[0]?.sent.at(-1)).toMatchObject({ type: "session", message: { type: "agent.background_work.list.request", agentId: AGENT } });
  });

  it("skips an item without an id, kind or start", async () => {
    const fake = daemon((requestId) => answer(requestId, [{ kind: "shell" }, { id: "b2", kind: "other", description: null, startedAt: "2026-01-01T11:00:00Z" }]));
    expect((await readBackgroundWork(AGENT, { home, open: fake.open })).map((item) => item.id)).toEqual(["b2"]);
  });

  // The daemon answered: it has no list for the agent (after its restart), so nothing it knows of runs.
  it("is an empty list when the daemon answers that it has no inventory", async () => {
    const fake = daemon((requestId) => answer(requestId, [], "Background work inventory is unavailable"));
    expect(await readBackgroundWork(AGENT, { home, open: fake.open })).toEqual([]);
  });

  it("is unavailable when the daemon never answers", async () => {
    await expect(readBackgroundWork(AGENT, { home, open: daemon(null).open, timeoutMs: 20 })).rejects.toThrow(/did not answer/);
  });

  it("is unavailable without a daemon home to read", async () => {
    await expect(readBackgroundWork(AGENT, { home: join(home, "missing"), open: daemon(null).open })).rejects.toThrow(DirectCancelUnavailable);
  });
});
