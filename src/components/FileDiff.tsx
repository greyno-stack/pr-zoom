import { isLockfile } from "@/core/diff/lockfiles";
import type { PrFile } from "@/core/fetch/github";

const STATUS_STYLES: Record<PrFile["status"], string> = {
  added: "bg-emerald-400/15 text-emerald-300",
  removed: "bg-red-400/15 text-red-300",
  modified: "bg-violet-400/15 text-violet-200",
  renamed: "bg-amber-400/15 text-amber-200",
  copied: "bg-amber-400/15 text-amber-200",
  changed: "bg-violet-400/15 text-violet-200",
  unchanged: "bg-white/10 text-zinc-300",
};

/** Colors one raw diff line by its first character. The patch parser replaces this later. */
function lineClass(line: string): string {
  if (line.startsWith("@@")) return "bg-violet-400/10 text-violet-300";
  if (line.startsWith("+")) return "bg-emerald-400/10 text-emerald-200";
  if (line.startsWith("-")) return "bg-red-400/10 text-red-200";
  return "text-zinc-400";
}

/**
 * One changed file: a summary row that expands to its raw diff. Uses the
 * browser's native <details>/<summary>, so it needs no client-side JavaScript.
 * Lockfiles start collapsed and are labeled "Generated file".
 */
export function FileDiff({ file }: { file: PrFile }) {
  const lockfile = isLockfile(file.filename);

  return (
    <details open={!lockfile} className="group rounded-lg border border-white/10 bg-white/[0.03]">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-2.5 text-xs select-none">
        <span className="text-zinc-500 transition-transform group-open:rotate-90">▸</span>
        <span className={`rounded px-1.5 py-0.5 font-medium ${STATUS_STYLES[file.status]}`}>
          {file.status}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-zinc-200">
          {file.previousFilename && (
            <span className="text-zinc-500">{file.previousFilename} → </span>
          )}
          {file.filename}
        </span>
        {lockfile && <span className="text-zinc-500">Generated file</span>}
        <span className="font-mono">
          <span className="text-emerald-300">+{file.additions}</span>{" "}
          <span className="text-red-300">−{file.deletions}</span>
        </span>
      </summary>

      <div className="border-t border-white/10">
        {file.patch ? (
          <pre className="overflow-x-auto py-2 font-mono text-xs leading-5">
            {file.patch.split("\n").map((line, i) => (
              <div key={i} className={`px-4 ${lineClass(line)}`}>
                {line || " "}
              </div>
            ))}
          </pre>
        ) : (
          <p className="px-4 py-3 text-xs text-zinc-500">
            Diff not available (binary file, or too large for GitHub to include).
          </p>
        )}
      </div>
    </details>
  );
}
