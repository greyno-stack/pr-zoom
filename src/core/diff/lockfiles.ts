/**
 * Lockfiles record the exact version of every installed package. A program
 * writes them, so a one-line dependency bump can change hundreds of lockfile
 * lines that a reviewer gets nothing from reading.
 *
 * PR Zoom de-emphasizes them rather than hiding them:
 *   - they are still listed, with their +/- counts (lockfile changes can matter
 *     for security, so they must stay visible)
 *   - their diff starts collapsed in the PR view
 *   - they don't count toward the changed-line size limit
 *   - they get no parsing or summarizing
 */

// Matched against the file's base name, so lockfiles in subfolders count too
// (for example packages/web/package-lock.json in a monorepo).
const LOCKFILE_NAMES = new Set([
  "pnpm-lock.yaml",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "deno.lock",
]);

/** True if the path (as GitHub reports it, with "/" separators) is a lockfile. */
export function isLockfile(path: string): boolean {
  const baseName = path.slice(path.lastIndexOf("/") + 1);
  return LOCKFILE_NAMES.has(baseName);
}

/** The minimum a size check needs to know about one changed file. */
export interface FileLineCounts {
  filename: string;
  additions: number;
  deletions: number;
}

/**
 * Changed lines that count toward the PR size limit: every file's additions
 * and deletions, except lockfiles.
 */
export function countedChangedLines(files: readonly FileLineCounts[]): number {
  let total = 0;
  for (const file of files) {
    if (!isLockfile(file.filename)) total += file.additions + file.deletions;
  }
  return total;
}
