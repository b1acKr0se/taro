import { describe, expect, it } from "vitest";

import { hostName, needsOtherHost, sameHost } from "./host-name";

describe("hostName", () => {
  it("lowercases up to the first dot", () => {
    expect(hostName("MacBook-Pro.local", null)).toBe("macbook-pro");
    expect(hostName("devbox", null)).toBe("devbox");
  });
  it("lets the setting win", () => {
    expect(hostName("MacBook-Pro.local", "macbook")).toBe("macbook");
    expect(hostName("devbox", "  ")).toBe("devbox");
  });
});

describe("sameHost", () => {
  it("matches a recorded raw hostname or this host's name", () => {
    expect(sameHost("MacBook-Pro.local", "macbook-pro", "MacBook-Pro.local")).toBe(true);
    expect(sameHost("macbook-pro", "macbook-pro", "MacBook-Pro.local")).toBe(true);
  });
  it("refuses another host", () => {
    expect(sameHost("devbox", "macbook", "MacBook-Pro.local")).toBe(false);
  });
});

describe("needsOtherHost", () => {
  it("names the other host only", () => {
    expect(needsOtherHost(["host-macbook"], "macbook")).toBeNull();
    expect(needsOtherHost(["host-macbook"], "devbox")).toBe("macbook");
    expect(needsOtherHost(["complexity-medium"], "devbox")).toBeNull();
  });
});
