import { describe, expect, it, vi } from "vitest";
import type { CacheEntry, PrCache } from "@/core/cache/pr-cache";
import { PrTooLargeError } from "@/core/fetch/errors";
import type { GitHubClient, PrFile, PrMeta } from "@/core/fetch/github";
import type { PrRef } from "@/core/fetch/parse-url";
import { loadPr, MAX_CHANGED_FILES, MAX_CHANGED_LINES, type LoadedPr } from "./load-pr";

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

describe("loadPr with a cache", () => {
  const NOW = new Date("2026-12-20T12:00:00Z");
  const now = () => NOW;
  const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

  const CACHED: LoadedPr = { meta: META, files: [file("src/a.ts", 3)], countedLines: 3 };

  /** An in-memory cache: one entry at most, which is all these tests need. */
  function fakeCache(entry: CacheEntry<LoadedPr> | null = null) {
    let stored = entry;
    return {
      get: vi.fn(async () => stored),
      save: vi.fn(async (_ref: PrRef, next: CacheEntry<LoadedPr>) => {
        stored = next;
      }),
    } satisfies PrCache<LoadedPr>;
  }

  it("loads from GitHub and saves when nothing is cached", async () => {
    const cache = fakeCache();
    const client = fakeClient({}, [file("src/a.ts", 3)]);
    const result = await loadPr(client, REF, { cache, now });

    expect(client.getPullRequestFiles).toHaveBeenCalledOnce();
    expect(cache.save).toHaveBeenCalledWith(REF, {
      headSha: META.headSha,
      data: result,
      fetchedAt: NOW,
    });
  });

  it("serves a recent entry without asking GitHub", async () => {
    const cache = fakeCache({ headSha: META.headSha, data: CACHED, fetchedAt: minutesAgo(5) });
    const client = fakeClient({}, []);
    const result = await loadPr(client, REF, { cache, now });

    expect(result).toBe(CACHED);
    expect(client.getPullRequest).not.toHaveBeenCalled();
    expect(cache.save).not.toHaveBeenCalled();
  });

  it("reuses the files of an older entry when the head commit is unchanged", async () => {
    const cache = fakeCache({ headSha: META.headSha, data: CACHED, fetchedAt: minutesAgo(11) });
    // Merged since we cached it: same commit, new details.
    const client = fakeClient({ state: "closed", merged: true }, []);
    const result = await loadPr(client, REF, { cache, now });

    expect(client.getPullRequestFiles).not.toHaveBeenCalled();
    expect(result.files).toBe(CACHED.files);
    expect(result.meta.merged).toBe(true);
    expect(cache.save).toHaveBeenCalledWith(REF, expect.objectContaining({ fetchedAt: NOW }));
  });

  it("fetches the files again when the head commit changed", async () => {
    const cache = fakeCache({
      headSha: "old".padEnd(40, "0"),
      data: CACHED,
      fetchedAt: minutesAgo(11),
    });
    const newFiles = [file("src/a.ts", 3), file("src/b.ts", 7)];
    const client = fakeClient({}, newFiles);
    const result = await loadPr(client, REF, { cache, now });

    expect(result.files).toBe(newFiles);
    expect(cache.save).toHaveBeenCalledWith(
      REF,
      expect.objectContaining({ headSha: META.headSha, data: result }),
    );
  });

  it("still loads from GitHub when the cache is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const cache = fakeCache();
    cache.get.mockRejectedValueOnce(new Error("connection refused"));
    cache.save.mockRejectedValueOnce(new Error("connection refused"));
    const files = [file("src/a.ts", 3)];
    const result = await loadPr(fakeClient({}, files), REF, { cache, now });

    expect(result.files).toBe(files);
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
