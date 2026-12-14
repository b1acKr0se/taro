import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { hostName, sameHost } from "../shared/host-name";
import { readHostSetting } from "./host-setting";

describe("readHostSetting", () => {
  it("reads the host-name key, and is null without file or key", async () => {
    const home = await mkdtemp(join(tmpdir(), "host-setting-"));
    try {
      expect(await readHostSetting(home)).toBeNull();
      await writeFile(join(home, "host.json"), "{}");
      expect(await readHostSetting(home)).toBeNull();
      await writeFile(join(home, "host.json"), '{"host-name":"macbook"}');
      expect(await readHostSetting(home)).toBe("macbook");
      await writeFile(join(home, "host.json"), "{not json");
      expect(await readHostSetting(home)).toBeNull();
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  });

  it("feeds hostName, and an old raw record still matches", async () => {
    const home = await mkdtemp(join(tmpdir(), "host-setting-"));
    try {
      await writeFile(join(home, "host.json"), '{"host-name":"macbook"}');
      const thisHost = hostName("MacBook-Pro.local", await readHostSetting(home));
      expect(thisHost).toBe("macbook");
      expect(sameHost("MacBook-Pro.local", thisHost, "MacBook-Pro.local")).toBe(true);
      expect(sameHost("devbox", thisHost, "MacBook-Pro.local")).toBe(false);
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  });
});
