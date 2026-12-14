/**
 * Loads one PR for the PR view: its details and changed files, with the size
 * limits applied. The Postgres cache will slot in here later, keyed by head SHA.
 */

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

export interface LoadedPr {
  meta: PrMeta;
  files: PrFile[];
  /** Changed lines counted toward the limit (lockfiles excluded). */
  countedLines: number;
}

export async function loadPr(client: GitHubClient, ref: PrRef): Promise<LoadedPr> {
  const meta = await client.getPullRequest(ref);

  // Early check: cheap, uses only the details we already have.
  if (meta.changedFiles > MAX_CHANGED_FILES) {
    throw new PrTooLargeError(meta.changedFiles, MAX_CHANGED_FILES, "changed files");
  }

  const files = await client.getPullRequestFiles(ref);

  // Precise check: needs per-file counts so lockfiles can be left out.
  const countedLines = countedChangedLines(files);
  if (countedLines > MAX_CHANGED_LINES) {
    throw new PrTooLargeError(countedLines, MAX_CHANGED_LINES, "changed lines");
  }

  return { meta, files, countedLines };
}
