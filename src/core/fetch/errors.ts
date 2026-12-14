/**
 * Typed errors for everything that can go wrong while loading a PR.
 *
 * Each error has a `code` the UI can switch on, and a `message` that is safe to
 * show to the user as-is. They are thrown (not returned like parsePrUrl's
 * errors) because they are exceptional: the page catches them in one place.
 */

export type GitHubErrorCode = "not_found" | "rate_limited" | "too_large" | "unavailable";

export class GitHubError extends Error {
  constructor(
    readonly code: GitHubErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

/** 404: the PR doesn't exist, or the repo is private (GitHub hides those as 404). */
export class PrNotFoundError extends GitHubError {
  constructor() {
    super(
      "not_found",
      "Pull request not found. Check the link, and that the repository is public.",
    );
  }
}

/** The GitHub API rate limit is used up. `resetAt` is when it refills, if known. */
export class RateLimitedError extends GitHubError {
  constructor(readonly resetAt: Date | null) {
    super(
      "rate_limited",
      resetAt
        ? `GitHub's rate limit was reached. Try again after ${resetAt.toISOString()}.`
        : "GitHub's rate limit was reached. Try again in a few minutes.",
    );
  }
}

/** The PR is over one of the size limits. */
export class PrTooLargeError extends GitHubError {
  constructor(
    readonly actual: number,
    readonly limit: number,
    readonly unit: "changed lines" | "changed files",
  ) {
    super(
      "too_large",
      `This pull request has ${actual.toLocaleString("en-US")} ${unit}; ` +
        `the limit is ${limit.toLocaleString("en-US")}. Lockfiles don't count toward it.`,
    );
  }
}

/** GitHub couldn't be reached, timed out, failed (5xx) or answered unexpectedly. */
export class GitHubUnavailableError extends GitHubError {
  constructor(readonly status: number | null = null) {
    super("unavailable", "Couldn't get this pull request from GitHub. Try again in a moment.");
  }
}
