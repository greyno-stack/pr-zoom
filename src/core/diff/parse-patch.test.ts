import { describe, expect, it } from "vitest";
import kyFiles from "../../../tests/fixtures/github/ky-867-files.json";
import { parsePatch, PatchParseError, type DiffLine } from "./parse-patch";

/** Builds a patch from lines, so tests can show the exact text. */
const patch = (...lines: string[]) => lines.join("\n");

/** Compact view of lines: "+3 foo" for added at new line 3, "-2 bar", " 1/1 baz". */
const brief = (lines: DiffLine[]) =>
  lines.map((l) =>
    l.kind === "add"
      ? `+${l.newLine} ${l.content}`
      : l.kind === "del"
        ? `-${l.oldLine} ${l.content}`
        : ` ${l.oldLine}/${l.newLine} ${l.content}`,
  );

describe("parsePatch", () => {
  it("numbers context, removed and added lines with two counters", () => {
    const hunks = parsePatch(
      patch("@@ -10,4 +10,5 @@ function f() {", " a", "-b", "+B", "+B2", " c", " d"),
    );

    expect(hunks).toHaveLength(1);
    expect(hunks[0]).toMatchObject({
      oldStart: 10,
      oldLines: 4,
      newStart: 10,
      newLines: 5,
      section: "function f() {",
    });
    expect(brief(hunks[0]!.lines)).toEqual([
      " 10/10 a",
      "-11 b",
      "+11 B",
      "+12 B2",
      " 12/13 c",
      " 13/14 d",
    ]);
  });

  it("resets the counters at each hunk", () => {
    const hunks = parsePatch(
      patch("@@ -1,2 +1,2 @@", "-x", "+X", " y", "@@ -50 +50,2 @@", " z", "+new"),
    );
    expect(hunks).toHaveLength(2);
    expect(brief(hunks[1]!.lines)).toEqual([" 50/50 z", "+51 new"]);
  });

  it("treats left-out counts as 1", () => {
    const [hunk] = parsePatch(patch("@@ -5 +5 @@", "-old", "+new"));
    expect(hunk).toMatchObject({ oldStart: 5, oldLines: 1, newStart: 5, newLines: 1 });
    expect(hunk?.section).toBeUndefined();
  });

  it("handles a new file (nothing before)", () => {
    const [hunk] = parsePatch(patch("@@ -0,0 +1,2 @@", "+line one", "+line two"));
    expect(brief(hunk!.lines)).toEqual(["+1 line one", "+2 line two"]);
  });

  it("handles a deleted file (nothing after)", () => {
    const [hunk] = parsePatch(patch("@@ -1,2 +0,0 @@", "-line one", "-line two"));
    expect(brief(hunk!.lines)).toEqual(["-1 line one", "-2 line two"]);
  });

  it("attaches 'No newline at end of file' to the line before it", () => {
    const [hunk] = parsePatch(
      patch(
        "@@ -1 +1 @@",
        "-a",
        "\\ No newline at end of file",
        "+a",
        "\\ No newline at end of file",
      ),
    );
    expect(hunk!.lines).toHaveLength(2);
    expect(hunk!.lines.every((l) => l.noNewlineAtEnd)).toBe(true);
  });

  it("keeps code that looks like diff syntax as content", () => {
    const [hunk] = parsePatch(patch("@@ -1,2 +1,2 @@", " @@ not a header", "--x", "+++y"));
    expect(brief(hunk!.lines)).toEqual([" 1/1 @@ not a header", "-2 -x", "+2 ++y"]);
  });

  it("tolerates Windows line endings, a trailing newline and stripped blank context lines", () => {
    const [hunk] = parsePatch("@@ -1,3 +1,3 @@\r\n a\r\n\r\n-b\r\n+c\r\n");
    expect(brief(hunk!.lines)).toEqual([" 1/1 a", " 2/2 ", "-3 b", "+3 c"]);
  });

  it("returns no hunks for an empty patch", () => {
    expect(parsePatch("")).toEqual([]);
  });

  it.each([
    ["a hunk shorter than its header", patch("@@ -1,3 +1,3 @@", " a")],
    ["a hunk longer than its header", patch("@@ -1 +1 @@", " a", " b")],
    ["text before the first hunk", patch("diff --git a/x b/x", "@@ -1 +1 @@", " a")],
    ["a malformed header", patch("@@ -x +1 @@", " a")],
    ["an unknown line prefix", patch("@@ -1,2 +1,2 @@", " a", "?b")],
  ])("rejects %s", (_name, text) => {
    expect(() => parsePatch(text)).toThrow(PatchParseError);
  });

  it("agrees with GitHub's own +/- counts on a real patch (ky #867)", () => {
    for (const file of kyFiles) {
      const lines = parsePatch(file.patch).flatMap((h) => h.lines);
      expect(lines.filter((l) => l.kind === "add")).toHaveLength(file.additions);
      expect(lines.filter((l) => l.kind === "del")).toHaveLength(file.deletions);
    }
  });
});
