import Link from "next/link";

// The folder names in square brackets are URL parameters, like :owner in
// Express. In Next.js 15+ `params` is a Promise, so the page awaits it.
interface PrPageProps {
  params: Promise<{ owner: string; repo: string; number: string }>;
}

// Placeholder: the GitHub client and the raw diff view plug in here next.
export default async function PrPage({ params }: PrPageProps) {
  const { owner, repo, number } = await params;

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <Link href="/" className="text-sm text-violet-300/80 hover:text-violet-200">
        ← New pull request
      </Link>

      <h1 className="mt-6 font-mono text-2xl font-semibold">
        {owner}/{repo} <span className="text-zinc-500">#{number}</span>
      </h1>

      <div className="mt-8 rounded-lg border border-dashed border-white/15 p-8 text-zinc-400">
        The diff for this pull request will appear here once the GitHub client is built.
      </div>
    </main>
  );
}
