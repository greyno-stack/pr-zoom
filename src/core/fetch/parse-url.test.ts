import { describe, expect, it } from "vitest";
import { parsePrUrl } from "./parse-url";

describe("parsePrUrl", () => {
  it.each([
    ["https://github.com/vercel/next.js/pull/123", "vercel", "next.js", 123],
    ["github.com/vercel/next.js/pull/123", "vercel", "next.js", 123],
    ["https://www.github.com/a/b/pull/1/files", "a", "b", 1],
    ["  https://github.com/a/b/pull/42?diff=split#top  ", "a", "b", 42],
    ["HTTPS://GitHub.com/Owner-1/repo_name/pull/7/commits", "Owner-1", "repo_name", 7],
  ])("parses %s", (input, owner, repo, number) => {
    expect(parsePrUrl(input)).toEqual({ ok: true, pr: { owner, repo, number } });
  });

  it.each([
    ["", "Paste a GitHub"],
    ["not a url at all", "doesn't look like a URL"],
    ["https://gitlab.com/a/b/pull/1", "Only github.com"],
    ["https://github.com/a/b", "Expected a URL"],
    ["https://github.com/a/b/issues/1", "Expected a URL"],
    ["https://github.com/a/b/pull/abc", "positive whole number"],
    ["https://github.com/a/b/pull/0", "positive whole number"],
    ["https://github.com/-bad/b/pull/1", "not valid"],
  ])("rejects %j", (input, message) => {
    const result = parsePrUrl(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(message);
  });
});
