import { describe, expect, it } from "vitest";

import { mergeVisibleOrder } from "./project-order";

describe("mergeVisibleOrder", () => {
  it("keeps a hidden project in its slot while the others are dragged", () => {
    // tabs a, b, c with b hidden; c dragged before a.
    expect(mergeVisibleOrder(["a", "b", "c"], new Set(["b"]), ["c", "a"])).toEqual(["c", "b", "a"]);
  });

  it("is the dragged order when nothing is hidden", () => {
    expect(mergeVisibleOrder(["a", "b", "c"], new Set(), ["c", "a", "b"])).toEqual(["c", "a", "b"]);
  });

  it("keeps a visible project the drag did not name, and ignores a repeated or hidden name", () => {
    expect(mergeVisibleOrder(["a", "b", "c", "d"], new Set(["b"]), ["d", "d", "b", "a"])).toEqual(["d", "b", "a", "c"]);
  });
});
