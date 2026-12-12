"use client";
// "use client" makes this a Client Component: it runs in the browser, so it can
// use state, events and the router. Everything it imports is bundled for the
// browser too, which is fine for parsePrUrl because core/ has no server-only code.

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { parsePrUrl } from "@/core/fetch/parse-url";
import { EXAMPLE_PRS } from "./example-prs";

const PLACEHOLDER_URL = "https://github.com/vercel/next.js/pull/12345";

export function PrUrlForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Only show errors after the first submit, so the user isn't scolded mid-typing.
  const [submitted, setSubmitted] = useState(false);

  function handleChange(next: string) {
    setValue(next);
    if (submitted) {
      const result = parsePrUrl(next);
      setError(result.ok ? null : result.error);
    }
  }

  /** Validates a URL and, if it's a PR link, goes to that PR's page. */
  function open(url: string) {
    setSubmitted(true);
    const result = parsePrUrl(url);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    const { owner, repo, number } = result.pr;
    router.push(`/pr/${owner}/${repo}/${number}`);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); // stop the browser's full-page form submission
    open(value);
  }

  /** Fills the search box with an example link; the user clicks Zoom to open it. */
  function handleExample(url: string) {
    setValue(url);
    setError(null); // example links are always valid, so clear any earlier error
    inputRef.current?.focus(); // so pressing Enter opens it right away
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <label htmlFor="pr-url" className="mb-1.5 block text-xs font-medium text-zinc-400">
        Pull request URL
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={inputRef}
          id="pr-url"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          placeholder={PLACEHOLDER_URL}
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          aria-invalid={error !== null}
          aria-describedby={error ? "pr-url-error" : undefined}
          className="flex-1 rounded-md border border-white/10 bg-white/5 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 focus:outline-none aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/30"
        />
        <button
          type="submit"
          className="rounded-md bg-violet-400 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-violet-300 focus-visible:ring-2 focus-visible:ring-violet-200 focus-visible:outline-none"
        >
          Zoom
        </button>
      </div>
      {error && (
        <p id="pr-url-error" role="alert" className="mt-1.5 text-xs text-red-400">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <span className="text-xs text-zinc-500">Or try an example:</span>
        {EXAMPLE_PRS.map((example) => (
          <button
            key={example.url}
            type="button" // not "submit": clicking must not submit the form's current text
            onClick={() => handleExample(example.url)}
            title={example.url}
            className="rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1 text-xs text-violet-200 transition-colors hover:border-violet-300/40 hover:bg-violet-400/20 focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:outline-none"
          >
            {example.label}
          </button>
        ))}
      </div>
    </form>
  );
}
