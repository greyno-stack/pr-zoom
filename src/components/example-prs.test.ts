import { describe, expect, it } from "vitest";
import { parsePrUrl } from "@/core/fetch/parse-url";
import { EXAMPLE_PRS } from "./example-prs";

describe("EXAMPLE_PRS", () => {
  it.each(EXAMPLE_PRS)("$label is a valid pull request URL", ({ url }) => {
    expect(parsePrUrl(url).ok).toBe(true);
  });

  it("has unique labels and URLs", () => {
    expect(new Set(EXAMPLE_PRS.map((e) => e.label)).size).toBe(EXAMPLE_PRS.length);
    expect(new Set(EXAMPLE_PRS.map((e) => e.url)).size).toBe(EXAMPLE_PRS.length);
  });
});
