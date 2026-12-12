import { PrUrlForm } from "@/components/PrUrlForm";

// A Server Component: rendered to HTML on the server. The interactive form
// inside it is a Client Component, so only that part runs in the browser.
export default function HomePage() {
  return (
    <main className="mx-auto max-w-xl px-6 pt-24 text-center sm:pt-32">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">PR Zoom</h1>
      <p className="mt-3 text-sm text-zinc-400">
        Paste a public GitHub pull request. See its changes grouped and labeled (behavior change,
        refactor, rename, tests, config) before you read a single line of diff.
      </p>

      <div className="mt-8 text-left">
        <PrUrlForm />
      </div>

      <p className="mt-4 text-xs text-zinc-500">
        TypeScript and JavaScript only, public repos only, up to about 1,500 changed lines.
      </p>
    </main>
  );
}
