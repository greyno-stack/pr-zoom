/**
 * Loads one PR for the PR view: its details and changed files, with the size
 * limits applied, going through the cache when one is given.
 *
 * Cache policy:
 * 1. Checked in the last 10 minutes: serve from the cache, no GitHub requests.
 * 2. Older: fetch the PR's details (1 request). If the head commit is
 *    unchanged, the files are too, so reuse them with the fresh details.
 * 3. New head commit, or nothing cached: fetch the files as well.
 */

import type { CacheEntry, PrCache } from "@/core/cache/pr-cache";
import { countedChangedLines } from "@/core/diff/lockfiles";
import { PrTooLargeError } from "@/core/fetch/errors";
import type { GitHubClient, PrFile, PrMeta } from "@/core/fetch/github";
import type { PrRef } from "@/core/fetch/parse-url";

/** Changed lines allowed, not counting lockfiles. From the project brief. */
export const MAX_CHANGED_LINES = 1_500;

/**
 * Checked on the PR details, before downloading the file list. Generous on
 * purpose: its only job is to stop us paging through enormous PRs. The precise
 * check is MAX_CHANGED_LINES, which needs the per-file counts.
 */
export const MAX_CHANGED_FILES = 300;

/** How long a cached PR is served without asking GitHub. */
export const CACHE_FRESH_MS = 10 * 60 * 1000;

export interface LoadedPr {
  meta: PrMeta;
  files: PrFile[];
  /** Changed lines counted toward the limit (lockfiles excluded). */
  countedLines: number;
}

export interface LoadPrOptions {
  /** Without a cache, every call goes to GitHub. */
  cache?: PrCache<LoadedPr>;
  /** The current time. Tests pass a fixed clock. */
  now?: () => Date;
}

export async function loadPr(
  github: GitHubClient,
  ref: PrRef,
  options: LoadPrOptions = {},
): Promise<LoadedPr> {
  const { cache, now = () => new Date() } = options;
  const cached = cache ? await readCache(cache, ref) : null;

  // 1. Checked recently: no GitHub requests at all.
  if (cached && now().getTime() - cached.fetchedAt.getTime() < CACHE_FRESH_MS) {
    return cached.data;
  }

  const meta = await github.getPullRequest(ref);

  // 2. Same head commit, so same files. Keep the fresh details: the title or
  //    merged state can change without a new commit.
  // 3. Otherwise, fetch the files.
  const pr =
    cached && cached.headSha === meta.headSha
      ? { ...cached.data, meta }
      : await loadFiles(github, ref, meta);

  if (cache) {
    await writeCache(cache, ref, { headSha: meta.headSha, data: pr, fetchedAt: now() });
  }
  return pr;
}

/** Fetches the file list and applies both size limits. */
async function loadFiles(github: GitHubClient, ref: PrRef, meta: PrMeta): Promise<LoadedPr> {
  // Early check: cheap, uses only the details we already have.
  if (meta.changedFiles > MAX_CHANGED_FILES) {
    throw new PrTooLargeError(meta.changedFiles, MAX_CHANGED_FILES, "changed files");
  }

  const files = await github.getPullRequestFiles(ref);

  // Precise check: needs per-file counts so lockfiles can be left out.
  const countedLines = countedChangedLines(files);
  if (countedLines > MAX_CHANGED_LINES) {
    throw new PrTooLargeError(countedLines, MAX_CHANGED_LINES, "changed lines");
  }

  return { meta, files, countedLines };
}

// The cache only makes things faster. If the database is down, log it and
// use GitHub instead of failing the page.

async function readCache(cache: PrCache<LoadedPr>, ref: PrRef) {
  try {
    return await cache.get(ref);
  } catch (error) {
    console.error("PR cache read failed:", error);
    return null;
  }
}

async function writeCache(cache: PrCache<LoadedPr>, ref: PrRef, entry: CacheEntry<LoadedPr>) {
  try {
    await cache.save(ref, entry);
  } catch (error) {
    console.error("PR cache write failed:", error);
  }
}
