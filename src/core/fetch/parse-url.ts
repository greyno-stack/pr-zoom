/** Identifies one pull request on GitHub. */
export interface PrRef {
  owner: string;
  repo: string;
  number: number;
}

export type ParseResult = { ok: true; pr: PrRef } | { ok: false; error: string };

// GitHub owner names: letters, digits and single hyphens, up to 39 characters.
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
// Repo names: letters, digits, ".", "_" and "-", up to 100 characters.
const REPO = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Parses a pull request URL such as
 *   https://github.com/vercel/next.js/pull/123
 *   github.com/vercel/next.js/pull/123/files
 * into { owner, repo, number }.
 *
 * Returns a result object instead of throwing, so the caller (an API route or a
 * form) can show the error message directly to the user.
 */
export function parsePrUrl(input: string): ParseResult {
  const trimmed = input.trim();
  if (trimmed === "") return { ok: false, error: "Paste a GitHub pull request URL." };

  // Accept URLs pasted without the scheme.
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return { ok: false, error: "That doesn't look like a URL." };
  }

  const host = url.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    return { ok: false, error: "Only github.com pull request URLs are supported." };
  }

  // Path: /{owner}/{repo}/pull/{number}[/files|/commits|...]
  const [owner, repo, kind, num] = url.pathname.split("/").filter(Boolean);
  if (!owner || !repo || kind !== "pull" || !num) {
    return {
      ok: false,
      error: "Expected a URL like https://github.com/owner/repo/pull/123.",
    };
  }
  if (!OWNER.test(owner) || !REPO.test(repo)) {
    return { ok: false, error: "The owner or repository name is not valid." };
  }
  if (!/^\d+$/.test(num) || Number(num) < 1) {
    return { ok: false, error: "The pull request number must be a positive whole number." };
  }

  return { ok: true, pr: { owner, repo: repo.replace(/\.git$/, ""), number: Number(num) } };
}
