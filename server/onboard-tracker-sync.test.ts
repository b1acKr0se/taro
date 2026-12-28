import { execFileSync } from "node:child_process";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { trackerSyncFor } from "./onboard";

let repository = "";

beforeEach(async () => {
  repository = await realpath(await mkdtemp(join(tmpdir(), "taro-onboard-sync-")));
  execFileSync("git", ["-C", repository, "init", "-q", "-b", "main"]);
});

afterEach(async () => {
  await rm(repository, { recursive: true, force: true });
});

describe("trackerSyncFor", () => {
  it("keeps tickets local when the repository has no origin, whatever was asked", async () => {
    expect(await trackerSyncFor(repository, "remote")).toBe("local");
    expect(await trackerSyncFor(repository, "local")).toBe("local");
  });

  it("keeps what was asked once origin exists", async () => {
    execFileSync("git", ["-C", repository, "remote", "add", "origin", "https://example.com/notes-app.git"]);
    expect(await trackerSyncFor(repository, "remote")).toBe("remote");
    expect(await trackerSyncFor(repository, "local")).toBe("local");
  });
});
