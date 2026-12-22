import Link from "next/link";
import { notFound } from "next/navigation";
import { FileDiff } from "@/components/FileDiff";
import { GitHubError } from "@/core/fetch/errors";
import { parsePrUrl } from "@/core/fetch/parse-url";
import { github } from "@/pr/github-client";
import { loadPr, type LoadedPr } from "@/pr/load-pr";
import { prCache } from "@/pr/db";

// The folder names in square brackets are URL parameters, like :owner in
// Express. In Next.js 15+ `params` is a Promise, so the page awaits it.
interface PrPageProps {
  params: Promise<{ owner: string; repo: string; number: string }>;
}

/** The PR view: a PR's details and its changed files, each expandable to its diff. */
export default async function PrPage({ params }: PrPageProps) {
  const { owner, repo, number } = await params;

  // Someone can type any URL, so validate the parts with the same parser the form uses.
  const parsed = parsePrUrl(`github.com/${owner}/${repo}/pull/${number}`);
  if (!parsed.ok) notFound();

  let pr: LoadedPr;
  try {
    pr = await loadPr(github, parsed.pr, { cache: prCache });
  } catch (error) {
    // Expected failures get a friendly message; anything else is a real bug
    // and goes to Next.js's error handling.
    if (error instanceof GitHubError) {
      return <ErrorView title={`${owner}/${repo} #${number}`} message={error.message} />;
    }
    throw error;
  }

  const { meta, files } = pr;
  const state = meta.merged ? "merged" : meta.state;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <BackLink />

      <header className="mt-6">
        <p className="font-mono text-xs text-zinc-500">
          {meta.owner}/{meta.repo} #{meta.number}
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">{meta.title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
          <span className="rounded bg-violet-400/15 px-1.5 py-0.5 text-violet-200">{state}</span>
          <span>by {meta.author}</span>
          <span>
            {files.length} {files.length === 1 ? "file" : "files"} changed ·{" "}
            <span className="text-emerald-300">+{meta.additions}</span>{" "}
            <span className="text-red-300">−{meta.deletions}</span>
          </span>
          <a href={meta.htmlUrl} className="text-violet-300 hover:text-violet-200">
            View on GitHub ↗
          </a>
        </p>
      </header>

      <section className="mt-8 flex flex-col gap-3">
        {files.map((file) => (
          <FileDiff key={file.filename} file={file} />
        ))}
      </section>
    </main>
  );
}

function BackLink() {
  return (
    <Link href="/" className="text-sm text-violet-300/80 hover:text-violet-200">
      ← New pull request
    </Link>
  );
}

function ErrorView({ title, message }: { title: string; message: string }) {
  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <BackLink />
      <h1 className="mt-6 font-mono text-lg text-zinc-300">{title}</h1>
      <p
        role="alert"
        className="mt-6 rounded-lg border border-red-400/30 bg-red-400/10 p-6 text-sm text-red-200"
      >
        {message}
      </p>
    </main>
  );
}
