/**
 * One-click example pull requests shown under the search bar, so someone trying
 * the app doesn't have to go find a suitable PR first.
 *
 * Each is a real, merged, public TypeScript PR well under the ~1,500 changed-line
 * limit, chosen to show off one kind of change. They double as the "demo PRs" to
 * check each milestone against.
 */
export interface ExamplePr {
  /** Short button text. */
  label: string;
  /** Full GitHub pull request URL. */
  url: string;
}

export const EXAMPLE_PRS: ExamplePr[] = [
  // ky: fixes extend() dropping a numeric retry limit. 2 files, +47 −2: the fix
  // in source/utils/merge.ts plus a regression test.
  { label: "Small bug fix", url: "https://github.com/sindresorhus/ky/pull/867" },

  // date-fns: refactors intlFormatDistance's options into a shared type.
  // 4 files, +37 −14, including an ESLint config tweak.
  { label: "Refactor", url: "https://github.com/date-fns/date-fns/pull/3796" },

  // hono: renames the accept helper to accepts. 10 files: folder moves, renamed
  // tests, updated package.json exports.
  { label: "Rename + move", url: "https://github.com/honojs/hono/pull/2063" },

  // ky: fixes signal replacement when extending instances. 4 files, +79 −7:
  // source fix, a type change, readme docs and new tests in one PR.
  { label: "Fix + docs + tests", url: "https://github.com/sindresorhus/ky/pull/880" },
];
