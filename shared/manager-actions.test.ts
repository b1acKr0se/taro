import { describe, expect, it } from "vitest";

import { MANAGER_ACTION_LABELS, managerPaneNotice, managerSettingsActions, replaceFirstDialog, replaceManagerNotice, replaceManagerOffered } from "./manager-actions";

describe("managerSettingsActions", () => {
  it("offers only Start manager when there is none", () => {
    expect(managerSettingsActions(null).kinds).toEqual(["launch"]);
  });

  it("offers Resume first and a fresh start, saying the old conversation is archived, not deleted", () => {
    for (const status of ["idle", "error", "running"]) {
      const { kinds, description } = managerSettingsActions({ status });
      expect(kinds).toEqual(["resume", "fresh"]);
      expect(description).toContain("its conversation kept");
      expect(description).toContain("archived, not deleted");
    }
    expect(kinds()).toEqual(["Resume manager", "Start a fresh manager"]);
  });

  it("says a crashed manager stopped with an error", () => {
    expect(managerSettingsActions({ status: "error" }).description).toMatch(/^The manager stopped with an error\. /);
    expect(managerSettingsActions({ status: "idle" }).description).not.toContain("error");
  });
});

describe("managerPaneNotice", () => {
  it("points a crashed manager to Resume, and says nothing otherwise", () => {
    expect(managerPaneNotice({ status: "error" })).toContain("Resume manager");
    expect(managerPaneNotice({ status: "idle" })).toBeNull();
    expect(managerPaneNotice({ status: "running" })).toBeNull();
    expect(managerPaneNotice(null)).toBeNull();
  });
});

function kinds(): string[] {
  return managerSettingsActions({ status: "error" }).kinds.map((kind) => MANAGER_ACTION_LABELS[kind]);
}

describe("replaceManagerOffered (TR-128, TR-145)", () => {
  const now = Date.parse("2026-01-05T12:00:00Z");
  const model = "claude-opus-5-5";
  /** A manager whose newest request was `agoMs` ago and whose cache lives `lifetimeMs`. */
  const manager = (agoMs: number, values: { tokens?: number | null; status?: string; lifetimeMs?: number } = {}) => ({
    status: values.status ?? "idle",
    contextUsedTokens: values.tokens === undefined ? 500_000 : values.tokens,
    model,
    cache: { lifetimeMs: values.lifetimeMs ?? 60 * 60_000, lastRequestAt: new Date(now - agoMs).toISOString(), cachedTokens: null, model },
  });
  const minute = 60_000;

  it("offers it once the manager's own cache expired, whatever its lifetime, and says how long ago", () => {
    expect(replaceManagerOffered(manager(60 * minute), now)).toEqual({ reason: "expired", agoMs: 0 });
    expect(replaceManagerOffered(manager(70 * minute), now)).toEqual({ reason: "expired", agoMs: 10 * minute });
    expect(replaceManagerOffered(manager(8 * minute, { lifetimeMs: 5 * minute }), now)).toEqual({ reason: "expired", agoMs: 3 * minute });
  });

  it("offers it as cold, not expired, when the manager's model changed", () => {
    expect(replaceManagerOffered({ ...manager(10 * minute), model: "claude-sonnet-5-5" }, now)).toEqual({ reason: "model", agoMs: 10 * minute });
  });

  it("not while the cache is warm", () => {
    expect(replaceManagerOffered(manager(60 * minute - 1), now)).toBeNull();
    expect(replaceManagerOffered(manager(6 * minute, { lifetimeMs: 60 * minute }), now)).toBeNull();
    expect(replaceManagerOffered(manager(0), now)).toBeNull();
  });

  it("not at 100k or under, nor with no usage reported", () => {
    for (const tokens of [100_000, 0, null]) expect(replaceManagerOffered(manager(2 * 60 * minute, { tokens }), now)).toBeNull();
  });

  it("not unless idle: mid-turn, starting, crashed or absent", () => {
    for (const status of ["running", "initializing", "error", "closed"]) expect(replaceManagerOffered(manager(2 * 60 * minute, { status }), now)).toBeNull();
    expect(replaceManagerOffered(null, now)).toBeNull();
  });

  it("not when its cache is unknown", () => {
    expect(replaceManagerOffered({ ...manager(2 * 60 * minute), cache: null }, now)).toBeNull();
    expect(replaceManagerOffered({ status: "idle", contextUsedTokens: 500_000, model }, now)).toBeNull();
  });

  it("says how long the cache has been cold, why and what replacing keeps", () => {
    const text = replaceManagerNotice("142k", { reason: "expired", agoMs: 12 * minute });
    expect(text).toContain("expired 12m ago");
    expect(text).toContain("142k tokens");
    expect(text).toContain("uncached");
    expect(text).toContain("tickets are kept");
    expect(replaceManagerNotice("142k", { reason: "model", agoMs: 60_000 })).toContain("Its model changed, so its prompt cache is cold with 142k tokens");
  });
});

describe("replaceFirstDialog", () => {
  const notice = replaceManagerNotice("142k", { reason: "expired", agoMs: 600_000 });
  it("explains the cold cache with the context's size and recommends replacing, whatever was pressed", () => {
    for (const action of ["catch-up", "compact", "suggestion", "send"] as const) {
      const { title, body } = replaceFirstDialog(action, notice);
      expect(title).toBe("Replace the manager first?");
      expect(body).toContain(notice);
      expect(body).toMatch(/Replacing it first is recommended\.$/);
    }
  });

  it("names going ahead after the press it stands for", () => {
    expect(replaceFirstDialog("catch-up", notice).goAhead).toBe("Catch up anyway");
    expect(replaceFirstDialog("compact", notice).goAhead).toBe("Compact anyway");
    expect(replaceFirstDialog("suggestion", notice).goAhead).toBe("Send suggestion anyway");
    expect(replaceFirstDialog("send", notice).goAhead).toBe("Send anyway");
  });
});
