import type { ReactNode } from "react";
import { isLockfile } from "@/core/diff/lockfiles";
import { parsePatch, PatchParseError, type DiffLine, type Hunk } from "@/core/diff/parse-patch";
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

const LINE_STYLES: Record<DiffLine["kind"], { row: string; marker: string }> = {
  add: { row: "bg-emerald-400/10 text-emerald-100", marker: "+" },
  del: { row: "bg-red-400/10 text-red-100", marker: "-" },
  context: { row: "text-zinc-400", marker: " " },
};

/**
 * One changed file: a summary row that expands to its diff, with old and new
 * line numbers. Uses the browser's native <details>/<summary>, so it needs no
 * client-side JavaScript. Lockfiles start collapsed and are labeled "Generated file".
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
        <DiffBody file={file} />
      </div>
    </details>
  );
}

function DiffBody({ file }: { file: PrFile }) {
  if (!file.patch) {
    // A pure rename (same content, new path) has no patch either: say so
    // instead of blaming a binary file.
    const pureRename = file.status === "renamed" && file.additions + file.deletions === 0;
    return (
      <Note>
        {pureRename
          ? "Renamed without content changes."
          : "Diff not available (binary file, or too large for GitHub to include)."}
      </Note>
    );
  }

  let hunks: Hunk[];
  try {
    hunks = parsePatch(file.patch);
  } catch (error) {
    if (!(error instanceof PatchParseError)) throw error;
    // Unexpected patch format: still show the text, just without line numbers.
    return (
      <>
        <Note>
          Couldn&apos;t read this diff&apos;s structure, so it&apos;s shown as plain text.
        </Note>
        <pre className="overflow-x-auto px-4 pb-3 font-mono text-xs leading-5 text-zinc-400">
          {file.patch}
        </pre>
      </>
    );
  }

  return (
    <div className="overflow-x-auto py-1">
      <table className="w-full border-collapse font-mono text-xs leading-5">
        <tbody>
          {hunks.map((hunk, h) => (
            <HunkRows key={h} hunk={hunk} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HunkRows({ hunk }: { hunk: Hunk }) {
  const header = `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`;
  return (
    <>
      <tr className="bg-violet-400/10 text-violet-300">
        <td colSpan={3} className="px-4 py-0.5 whitespace-pre">
          {header}
          {hunk.section && <span className="text-violet-300/60"> {hunk.section}</span>}
        </td>
      </tr>
      {hunk.lines.map((line, i) => {
        const style = LINE_STYLES[line.kind];
        return (
          <tr key={i} className={style.row}>
            <LineNumber value={line.oldLine} />
            <LineNumber value={line.newLine} />
            <td className="w-full pr-4 pl-2 whitespace-pre">
              <span className="text-zinc-500 select-none">{style.marker} </span>
              {line.content}
              {line.noNewlineAtEnd && (
                <span className="ml-2 text-zinc-500 select-none" title="No newline at end of file">
                  ⏎̸
                </span>
              )}
            </td>
          </tr>
        );
      })}
    </>
  );
}

/** Line-number gutter cell. select-none keeps numbers out of copied code. */
function LineNumber({ value }: { value: number | null }) {
  return (
    <td className="w-px px-2 text-right whitespace-nowrap text-zinc-600 select-none">
      {value ?? ""}
    </td>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="px-4 py-3 text-xs text-zinc-500">{children}</p>;
}
