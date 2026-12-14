import { describe, expect, it } from "vitest";
import { countedChangedLines, isLockfile } from "./lockfiles";

describe("isLockfile", () => {
  it.each([
    "pnpm-lock.yaml",
    "package-lock.json",
    "yarn.lock",
    "bun.lockb",
    "packages/web/package-lock.json",
    "apps/api/pnpm-lock.yaml",
  ])("recognizes %s", (path) => {
    expect(isLockfile(path)).toBe(true);
  });

  it.each([
    "package.json",
    "src/yarn.lock.ts", // name only resembles a lockfile
    "docs/pnpm-lock.yaml.md",
    "my-package-lock.json",
    "src/utils/merge.ts",
  ])("does not treat %s as a lockfile", (path) => {
    expect(isLockfile(path)).toBe(false);
  });
});

describe("countedChangedLines", () => {
  it("adds up additions and deletions but skips lockfiles", () => {
    const files = [
      { filename: "package.json", additions: 1, deletions: 1 },
      { filename: "pnpm-lock.yaml", additions: 812, deletions: 790 },
      { filename: "src/utils/merge.ts", additions: 14, deletions: 2 },
    ];
    expect(countedChangedLines(files)).toBe(18);
  });

  it("is 0 for a PR that only changes a lockfile", () => {
    expect(countedChangedLines([{ filename: "yarn.lock", additions: 50, deletions: 40 }])).toBe(0);
  });
});
