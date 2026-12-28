/** Each user-only RPC's handler calls the worker guard first: a removed call would let a ticket's owner accept its own work. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(resolve(import.meta.dirname, "..", "index.server.ts"), "utf8");

describe("worker guard wiring", () => {
  it.each([["projectStage", "readOrSetStage"], ["chooseProjectStart", "chooseStart"]])("%s guards project writes", (rpc, action) => {
    const start = source.indexOf(`server.handle(${rpc},`);
    const body = source.slice(start, source.indexOf("\n  });", start));
    const guard = body.indexOf("refuseProjectAgent(paseo, caller, project");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(body.indexOf(action));
    if (rpc === "projectStage") expect(body).toContain("if (stage !== undefined) await refuseProjectAgent");
  });

  it.each([
    ["acceptTicket", "refuseTicketWorker"],
    ["reopenTicket", "refuseTicketWorker"],
    ["requestChanges", "refuseTicketWorker"],
    ["changeQueuedSpec", "refuseTicketWorker"],
    ["closeRound", "refuseTicketWorker"],
    ["answerDecision", "refuseDecisionWorker"],
    ["dismissManagerQuestionRpc", "refuseDecisionWorker"],
  ])("%s calls %s before acting", (rpc, guard) => {
    const start = source.indexOf(`server.handle(${rpc},`);
    expect(start).toBeGreaterThan(-1);
    const body = source.slice(start, source.indexOf("\n  });", start));
    expect(body).toContain("caller");
    expect(body.indexOf(guard)).toBeGreaterThan(-1);
    expect(body.indexOf(guard)).toBeLessThan(body.indexOf("actions."));
  });
});
