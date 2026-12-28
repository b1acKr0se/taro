import { describe, expect, it } from "vitest";

import { captionOf, isFallbackCaption, viewerBarText } from "./viewer-bar";

describe("viewerBarText", () => {
  it("names the option and the position, the caption under them", () => {
    expect(viewerBarText({ title: "Floating pills", alt: "the list on a phone", index: 0, count: 2 })).toEqual({ heading: "Floating pills · 1 of 2", caption: "the list on a phone" });
  });

  it("names the option alone when it has one image", () => {
    expect(viewerBarText({ title: "Side rail", alt: "the list", index: 0, count: 1 })).toEqual({ heading: "Side rail", caption: "the list" });
  });

  it("keeps the position alone without an option, and no heading for a single image", () => {
    expect(viewerBarText({ alt: "the board on a phone", index: 2, count: 3 })).toEqual({ heading: "3 of 3", caption: "the board on a phone" });
    expect(viewerBarText({ title: "  ", alt: "the board", index: 0, count: 1 })).toEqual({ heading: null, caption: "the board" });
  });

  it("calls an image without a caption Image", () => {
    expect(captionOf("")).toBe("Image");
    expect(captionOf("  ")).toBe("Image");
    expect(viewerBarText({ alt: "", index: 0, count: 1 }).caption).toBe("Image");
  });
});

describe("isFallbackCaption", () => {
  it("is true for empty alt text and the fallback name, however spelt", () => {
    expect(isFallbackCaption("")).toBe(true);
    expect(isFallbackCaption("  ")).toBe(true);
    expect(isFallbackCaption("Image")).toBe(true);
    expect(isFallbackCaption(" image ")).toBe(true);
  });
  it("is false for a real description", () => {
    expect(isFallbackCaption("Login screen")).toBe(false);
    expect(isFallbackCaption("Image of the login screen")).toBe(false);
  });
});
