import { describe, expect, it, vi } from "vitest";
import kyFiles from "../../../tests/fixtures/github/ky-867-files.json";
import kyPull from "../../../tests/fixtures/github/ky-867-pull.json";
import { GitHubUnavailableError, PrNotFoundError, RateLimitedError } from "./errors";
import { createGitHubClient, nextPageUrl } from "./github";

const KY = { owner: "sindresorhus", repo: "ky", number: 867 };

/** A fake fetch that answers each call with the next prepared Response. */
function fakeFetch(...responses: Array<Response | Error>) {
  const queue = [...responses];
  return vi.fn<typeof fetch>(async () => {
    const next = queue.shift();
    if (!next) throw new Error("fakeFetch: no response left");
    if (next instanceof Error) throw next;
    return next;
  });
}

function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
  });
}

describe("getPullRequest", () => {
  it("maps a real GitHub response to PrMeta", async () => {
    const client = createGitHubClient({ fetch: fakeFetch(json(kyPull)) });
    const meta = await client.getPullRequest(KY);

    expect(meta).toMatchObject({
      owner: "sindresorhus",
      repo: "ky",
      number: 867,
      state: "closed",
      merged: true,
      additions: 47,
      deletions: 2,
      changedFiles: 2,
      htmlUrl: "https://github.com/sindresorhus/ky/pull/867",
    });
    expect(meta.title).toContain("retry");
    expect(meta.headSha).toMatch(/^[0-9a-f]{40}$/);
    expect(meta.baseSha).toMatch(/^[0-9a-f]{40}$/);
  });

  it("sends the API headers, and the token only when given", async () => {
    const withToken = fakeFetch(json(kyPull));
    await createGitHubClient({ fetch: withToken, token: "t0k" }).getPullRequest(KY);
    const sent = withToken.mock.calls[0] as unknown as [string, RequestInit];
    expect(sent[0]).toBe("https://api.github.com/repos/sindresorhus/ky/pulls/867");
    expect(sent[1].headers).toMatchObject({
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "pr-zoom",
      Authorization: "Bearer t0k",
    });

    const without = fakeFetch(json(kyPull));
    await createGitHubClient({ fetch: without }).getPullRequest(KY);
    const sentWithout = without.mock.calls[0] as unknown as [string, RequestInit];
    expect(sentWithout[1].headers).not.toHaveProperty("Authorization");
  });
});

describe("getPullRequestFiles", () => {
  it("maps a real GitHub response to PrFile[]", async () => {
    const client = createGitHubClient({ fetch: fakeFetch(json(kyFiles)) });
    const files = await client.getPullRequestFiles(KY);

    expect(files.map((f) => f.filename)).toEqual(["source/utils/merge.ts", "test/retry.ts"]);
    expect(files[0]).toMatchObject({ status: "modified", additions: 14, deletions: 2 });
    expect(files[0]?.patch).toMatch(/^@@ /);
  });

  it("follows the Link header across pages", async () => {
    const page2 = "https://api.github.com/repos/o/r/pulls/1/files?per_page=100&page=2";
    const fetchFn = fakeFetch(
      json([{ filename: "a.ts", status: "added", additions: 1, deletions: 0, patch: "@@" }], {
        headers: { link: `<${page2}>; rel="next", <${page2}>; rel="last"` },
      }),
      json([{ filename: "b.ts", status: "removed", additions: 0, deletions: 3 }]),
    );
    const files = await createGitHubClient({ fetch: fetchFn }).getPullRequestFiles({
      owner: "o",
      repo: "r",
      number: 1,
    });

    expect(files.map((f) => f.filename)).toEqual(["a.ts", "b.ts"]);
    expect(fetchFn.mock.calls[1]?.[0]).toBe(page2);
  });

  it("keeps renames and tolerates a missing patch", async () => {
    const client = createGitHubClient({
      fetch: fakeFetch(
        json([
          {
            filename: "src/accepts.ts",
            previous_filename: "src/accept.ts",
            status: "renamed",
            additions: 0,
            deletions: 0,
          },
        ]),
      ),
    });
    const [file] = await client.getPullRequestFiles(KY);
    expect(file).toEqual({
      filename: "src/accepts.ts",
      previousFilename: "src/accept.ts",
      status: "renamed",
      additions: 0,
      deletions: 0,
    });
  });
});

describe("errors", () => {
  const load = (fetchFn: typeof fetch) => createGitHubClient({ fetch: fetchFn }).getPullRequest(KY);

  it("turns 404 into PrNotFoundError", async () => {
    await expect(load(fakeFetch(json({}, { status: 404 })))).rejects.toBeInstanceOf(
      PrNotFoundError,
    );
  });

  it("turns an exhausted rate limit into RateLimitedError with the reset time", async () => {
    const response = json(
      {},
      { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1800000000" } },
    );
    const error = await load(fakeFetch(response)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitedError);
    expect((error as RateLimitedError).resetAt?.getTime()).toBe(1_800_000_000_000);
  });

  it("treats a 429 without headers as rate limited", async () => {
    await expect(load(fakeFetch(json({}, { status: 429 })))).rejects.toBeInstanceOf(
      RateLimitedError,
    );
  });

  it("treats a 403 that isn't a rate limit as unavailable", async () => {
    await expect(load(fakeFetch(json({}, { status: 403 })))).rejects.toBeInstanceOf(
      GitHubUnavailableError,
    );
  });

  it.each([500, 502, 503])("turns %i into GitHubUnavailableError", async (status) => {
    await expect(load(fakeFetch(json({}, { status })))).rejects.toBeInstanceOf(
      GitHubUnavailableError,
    );
  });

  it("turns a network failure into GitHubUnavailableError", async () => {
    await expect(load(fakeFetch(new TypeError("fetch failed")))).rejects.toBeInstanceOf(
      GitHubUnavailableError,
    );
  });

  it("rejects a response missing fields we rely on", async () => {
    await expect(load(fakeFetch(json({ title: "no shas" })))).rejects.toBeInstanceOf(
      GitHubUnavailableError,
    );
  });
});

describe("nextPageUrl", () => {
  it("finds rel=next among other links", () => {
    expect(nextPageUrl('<https://x/a?page=1>; rel="prev", <https://x/a?page=3>; rel="next"')).toBe(
      "https://x/a?page=3",
    );
  });

  it("returns null without a next link", () => {
    expect(nextPageUrl(null)).toBeNull();
    expect(nextPageUrl('<https://x/a?page=1>; rel="prev"')).toBeNull();
  });
});
