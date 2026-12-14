/**
 * A thin, typed client for the two GitHub REST endpoints PR mode needs:
 *
 *   GET /repos/{owner}/{repo}/pulls/{number}         → PR details
 *   GET /repos/{owner}/{repo}/pulls/{number}/files   → changed files + diffs
 *
 * It returns our own types (PrMeta, PrFile), not GitHub's JSON, so the rest of
 * the app doesn't depend on GitHub's response format. Failures become the typed
 * errors in errors.ts.
 *
 * `fetch` is passed in (defaulting to the global one) so tests can supply a fake
 * that serves saved responses: no network, no rate limit, same result every run.
 */

import { GitHubError, GitHubUnavailableError, PrNotFoundError, RateLimitedError } from "./errors";
import type { PrRef } from "./parse-url";

/** The parts of a PR's details that the app uses. */
export interface PrMeta {
  owner: string;
  repo: string;
  number: number;
  title: string;
  state: "open" | "closed";
  merged: boolean;
  author: string;
  htmlUrl: string;
  /** Commit the PR is based on ("before"). */
  baseSha: string;
  /** Latest commit of the PR ("after"). Same head commit = same diff, so it's the cache key. */
  headSha: string;
  /** Totals as GitHub reports them, lockfiles included. */
  additions: number;
  deletions: number;
  changedFiles: number;
}

export type PrFileStatus =
  "added" | "removed" | "modified" | "renamed" | "copied" | "changed" | "unchanged";

/** One changed file. */
export interface PrFile {
  filename: string;
  /** Set when the file was renamed or copied. */
  previousFilename?: string;
  status: PrFileStatus;
  additions: number;
  deletions: number;
  /** Unified diff text. Missing for binary files and diffs too large for GitHub to include. */
  patch?: string;
}

export interface GitHubClientOptions {
  /** Optional token: raises the rate limit from 60 to 5,000 requests an hour. */
  token?: string;
  fetch?: typeof fetch;
  baseUrl?: string;
  /** Per-request timeout. */
  timeoutMs?: number;
}

export interface GitHubClient {
  getPullRequest(ref: PrRef): Promise<PrMeta>;
  getPullRequestFiles(ref: PrRef): Promise<PrFile[]>;
}

const FILES_PER_PAGE = 100; // GitHub's maximum
const MAX_FILE_PAGES = 30; // GitHub lists at most 3,000 files for a PR

export function createGitHubClient(options: GitHubClientOptions = {}): GitHubClient {
  const {
    token,
    fetch: fetchFn = globalThis.fetch,
    baseUrl = "https://api.github.com",
    timeoutMs = 10_000,
  } = options;

  /** GETs a URL and returns the parsed JSON plus the response (for headers). */
  async function get(url: string): Promise<{ data: unknown; response: Response }> {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", // pin the API version
      "User-Agent": "pr-zoom", // GitHub rejects requests without one
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetchFn(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    } catch {
      // Network failure, DNS error or timeout.
      throw new GitHubUnavailableError();
    }

    if (!response.ok) throw errorFromResponse(response);

    try {
      return { data: await response.json(), response };
    } catch {
      throw new GitHubUnavailableError(response.status);
    }
  }

  function pullUrl(ref: PrRef): string {
    const owner = encodeURIComponent(ref.owner);
    const repo = encodeURIComponent(ref.repo);
    return `${baseUrl}/repos/${owner}/${repo}/pulls/${ref.number}`;
  }

  return {
    async getPullRequest(ref) {
      const { data } = await get(pullUrl(ref));
      return toPrMeta(ref, data);
    },

    async getPullRequestFiles(ref) {
      const files: PrFile[] = [];
      let url: string | null = `${pullUrl(ref)}/files?per_page=${FILES_PER_PAGE}`;

      // Follow the Link header's rel="next" until there are no more pages.
      for (let page = 0; url && page < MAX_FILE_PAGES; page++) {
        const { data, response } = await get(url);
        if (!Array.isArray(data)) throw new GitHubUnavailableError(response.status);
        for (const item of data) files.push(toPrFile(item));
        url = nextPageUrl(response.headers.get("link"));
      }
      return files;
    },
  };
}

/** Maps a failed response to one of our typed errors. */
function errorFromResponse(response: Response): GitHubError {
  const { status, headers } = response;

  if (status === 404) return new PrNotFoundError();

  // Primary rate limit: x-ratelimit-remaining is "0", reset is a Unix time in seconds.
  // Secondary rate limit: a retry-after header, in seconds.
  if (status === 403 || status === 429) {
    const reset = headers.get("x-ratelimit-reset");
    const retryAfter = headers.get("retry-after");
    if (headers.get("x-ratelimit-remaining") === "0" && reset) {
      return new RateLimitedError(new Date(Number(reset) * 1000));
    }
    if (retryAfter) return new RateLimitedError(new Date(Date.now() + Number(retryAfter) * 1000));
    if (status === 429) return new RateLimitedError(null);
  }

  return new GitHubUnavailableError(status);
}

/**
 * Reads the next page's URL from a Link header, for example:
 *   <https://api.github.com/...&page=2>; rel="next", <https://...&page=5>; rel="last"
 */
export function nextPageUrl(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(",")) {
    const match = /<([^>]+)>\s*;\s*rel="next"/.exec(part);
    if (match?.[1]) return match[1];
  }
  return null;
}

// --- Mapping GitHub's JSON to our types -------------------------------------
// GitHub's JSON arrives as `unknown`. These helpers check each field we use, so
// an unexpected response fails loudly here instead of deep inside the UI.

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null;
}

function str(obj: Json, key: string): string {
  const value = obj[key];
  if (typeof value !== "string") throw new GitHubUnavailableError();
  return value;
}

function num(obj: Json, key: string): number {
  const value = obj[key];
  if (typeof value !== "number") throw new GitHubUnavailableError();
  return value;
}

function obj(parent: Json, key: string): Json {
  const value = parent[key];
  if (!isObject(value)) throw new GitHubUnavailableError();
  return value;
}

function toPrMeta(ref: PrRef, data: unknown): PrMeta {
  if (!isObject(data)) throw new GitHubUnavailableError();
  const state = str(data, "state");
  return {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    title: str(data, "title"),
    state: state === "open" ? "open" : "closed",
    merged: data.merged === true,
    author: isObject(data.user) && typeof data.user.login === "string" ? data.user.login : "ghost",
    htmlUrl: str(data, "html_url"),
    baseSha: str(obj(data, "base"), "sha"),
    headSha: str(obj(data, "head"), "sha"),
    additions: num(data, "additions"),
    deletions: num(data, "deletions"),
    changedFiles: num(data, "changed_files"),
  };
}

const FILE_STATUSES = new Set<string>([
  "added",
  "removed",
  "modified",
  "renamed",
  "copied",
  "changed",
  "unchanged",
]);

function toPrFile(item: unknown): PrFile {
  if (!isObject(item)) throw new GitHubUnavailableError();
  const status = str(item, "status");
  const file: PrFile = {
    filename: str(item, "filename"),
    status: FILE_STATUSES.has(status) ? (status as PrFileStatus) : "modified",
    additions: num(item, "additions"),
    deletions: num(item, "deletions"),
  };
  if (typeof item.previous_filename === "string") file.previousFilename = item.previous_filename;
  if (typeof item.patch === "string") file.patch = item.patch;
  return file;
}
