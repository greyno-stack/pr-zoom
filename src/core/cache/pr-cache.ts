/**
 * A cache of loaded PRs, one entry per PR. loadPr depends on this interface,
 * not on Prisma, so its tests can use an in-memory fake with no database.
 */

import type { PrRef } from "@/core/fetch/parse-url";

export interface CacheEntry<T> {
  /** The PR's head commit when the data was loaded. */
  headSha: string;
  data: T;
  /** When the data was last confirmed current against GitHub. */
  fetchedAt: Date;
}

export interface PrCache<T> {
  get(ref: PrRef): Promise<CacheEntry<T> | null>;
  /** Insert or replace the PR's entry. */
  save(ref: PrRef, entry: CacheEntry<T>): Promise<void>;
  /** The head commit hasn't changed: only move fetchedAt forward. */
  touch(ref: PrRef, fetchedAt: Date): Promise<void>;
}
