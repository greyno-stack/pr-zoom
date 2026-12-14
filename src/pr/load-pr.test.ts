import { describe, expect, it, vi } from "vitest";
import { PrTooLargeError } from "@/core/fetch/errors";
import type { GitHubClient, PrFile, PrMeta } from "@/core/fetch/github";
import { loadPr, MAX_CHANGED_FILES, MAX_CHANGED_LINES } from "./load-pr";

const REF = { owner: "o", repo: "r", number: 1 };

const META: PrMeta = {
  ...REF,
  title: "Bump typescript",
  state: "open",
  merged: false,
  author: "someone",
  htmlUrl: "https://github.com/o/r/pull/1",
  baseSha: "a".repeat(40),
  headSha: "b".repeat(40),
  additions: 0,
  deletions: 0,
  changedFiles: 2,
};

/** A fake client: no network at all, just the data each test needs. */
function fakeClient(meta: Partial<PrMeta>, files: PrFile[]): GitHubClient {
  return {
    getPullRequest: vi.fn(async () => ({ ...META, ...meta })),
    getPullRequestFiles: vi.fn(async () => files),
  };
}

const file = (filename: string, additions: number, deletions = 0): PrFile => ({
  filename,
  status: "modified",
  additions,
  deletions,
});

describe("loadPr", () => {
  it("returns details and files for a PR within the limits", async () => {
    const files = [file("src/a.ts", 10, 5)];
    const result = await loadPr(fakeClient({}, files), REF);
    expect(result.files).toBe(files);
    expect(result.countedLines).toBe(15);
  });

  it("doesn't count lockfiles toward the line limit", async () => {
    const files = [file("package.json", 1, 1), file("pnpm-lock.yaml", 5_000, 4_000)];
    const result = await loadPr(fakeClient({}, files), REF);
    expect(result.countedLines).toBe(2);
  });

  it("rejects a PR over the line limit", async () => {
    const files = [file("src/big.ts", MAX_CHANGED_LINES + 1)];
    await expect(loadPr(fakeClient({}, files), REF)).rejects.toBeInstanceOf(PrTooLargeError);
  });

  it("rejects a PR with too many files without downloading the file list", async () => {
    const client = fakeClient({ changedFiles: MAX_CHANGED_FILES + 1 }, []);
    const error = await loadPr(client, REF).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PrTooLargeError);
    expect((error as PrTooLargeError).unit).toBe("changed files");
    expect(client.getPullRequestFiles).not.toHaveBeenCalled();
  });
});
