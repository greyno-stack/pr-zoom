/**
 * Parses a unified diff "patch" (the text GitHub gives for each changed file)
 * into hunks and lines, where every line knows its old and new line number.
 *
 * Example input:
 *   @@ -12,7 +12,9 @@ export const mergeRetry = (a, b) => {
 *    if (typeof b === 'number') {
 *   -    return {...a, limit: b};
 *   +    return {
 *   ...
 *
 * A hunk header "@@ -12,7 +12,9 @@" means: in the old file this region starts at
 * line 12 and spans 7 lines; in the new file it starts at line 12 and spans 9.
 * A count of 1 may be left out ("@@ -5 +5 @@"). Each following line starts with
 * a prefix: " " context (in both files), "-" removed (old only), "+" added (new
 * only), or "\" for the "\ No newline at end of file" note.
 *
 * The diff never states each line's number, so the parser keeps two counters:
 * context lines advance both, removed lines only the old one, added lines only
 * the new one. It also counts down the header's sizes, which tells it exactly
 * where each hunk ends and catches patches that don't match their headers.
 */

export type DiffLineKind = "context" | "add" | "del";

export interface DiffLine {
  kind: DiffLineKind;
  /** The line's text, without its " ", "+" or "-" prefix. */
  content: string;
  /** Line number in the old file; null for added lines. */
  oldLine: number | null;
  /** Line number in the new file; null for removed lines. */
  newLine: number | null;
  /** Set when a "\ No newline at end of file" note follows this line. */
  noNewlineAtEnd?: boolean;
}

export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  /** Optional hint git puts after the header, usually the enclosing function's first line. */
  section?: string;
  lines: DiffLine[];
}

/** The patch text doesn't follow the unified diff format. */
export class PatchParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PatchParseError";
  }
}

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;

export function parsePatch(patch: string): Hunk[] {
  const hunks: Hunk[] = [];
  let hunk: Hunk | null = null;

  // Current line numbers, and how many old/new lines the current hunk still has.
  let oldLine = 0;
  let newLine = 0;
  let oldLeft = 0;
  let newLeft = 0;

  const rawLines = patch.split("\n");
  for (let i = 0; i < rawLines.length; i++) {
    const lineNo = i + 1; // for error messages
    const raw = (rawLines[i] ?? "").replace(/\r$/, ""); // tolerate Windows line endings

    // A new hunk starts.
    if (raw.startsWith("@@")) {
      if (oldLeft > 0 || newLeft > 0) {
        throw new PatchParseError(
          `The hunk before line ${lineNo} is shorter than its header says.`,
        );
      }
      const match = HUNK_HEADER.exec(raw);
      if (!match) throw new PatchParseError(`Line ${lineNo} is not a valid hunk header: ${raw}`);

      hunk = {
        oldStart: Number(match[1]),
        oldLines: match[2] === undefined ? 1 : Number(match[2]),
        newStart: Number(match[3]),
        newLines: match[4] === undefined ? 1 : Number(match[4]),
        lines: [],
      };
      if (match[5]) hunk.section = match[5];
      hunks.push(hunk);

      oldLine = hunk.oldStart;
      newLine = hunk.newStart;
      oldLeft = hunk.oldLines;
      newLeft = hunk.newLines;
      continue;
    }

    // "\ No newline at end of file" describes the line just before it.
    if (raw.startsWith("\\")) {
      const previous = hunk?.lines.at(-1);
      if (previous) previous.noNewlineAtEnd = true;
      continue;
    }

    // Outside a hunk (before the first one, or after one is complete), only a
    // blank line is allowed, such as a trailing newline at the end of the patch.
    if (!hunk || (oldLeft === 0 && newLeft === 0)) {
      if (raw === "") continue;
      throw new PatchParseError(`Line ${lineNo} is outside any hunk.`);
    }

    // Some tools strip the trailing space from a blank context line, leaving "".
    const prefix = raw === "" ? " " : raw[0];
    const content = raw.slice(1);

    if (prefix === " ") {
      hunk.lines.push({ kind: "context", content, oldLine: oldLine++, newLine: newLine++ });
      oldLeft--;
      newLeft--;
    } else if (prefix === "-") {
      hunk.lines.push({ kind: "del", content, oldLine: oldLine++, newLine: null });
      oldLeft--;
    } else if (prefix === "+") {
      hunk.lines.push({ kind: "add", content, oldLine: null, newLine: newLine++ });
      newLeft--;
    } else {
      throw new PatchParseError(`Line ${lineNo} has an unknown prefix "${prefix}".`);
    }

    if (oldLeft < 0 || newLeft < 0) {
      throw new PatchParseError(`The hunk at line ${lineNo} is longer than its header says.`);
    }
  }

  if (oldLeft > 0 || newLeft > 0) {
    throw new PatchParseError("The last hunk is shorter than its header says.");
  }
  return hunks;
}
