import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { PrRef } from "@/core/fetch/parse-url";
import type { PrCache } from "./pr-cache";

/**
 * GitHub treats owner and repo names as case-insensitive, so they're stored
 * lowercase: "Sindresorhus/KY" and "sindresorhus/ky" share one row.
 */
function whereRef(ref: PrRef) {
  return {
    owner_repo_number: {
      owner: ref.owner.toLowerCase(),
      repo: ref.repo.toLowerCase(),
      number: ref.number,
    },
  };
}

export function createPrismaPrCache<T>(prisma: PrismaClient): PrCache<T> {
  return {
    async get(ref) {
      const row = await prisma.pullRequestCache.findUnique({ where: whereRef(ref) });
      if (!row) return null;
      // We wrote this JSON ourselves in save(), so we trust its shape.
      return { headSha: row.headSha, data: row.data as T, fetchedAt: row.fetchedAt };
    },

    async save(ref, entry) {
      const values = {
        headSha: entry.headSha,
        data: entry.data as Prisma.InputJsonValue,
        fetchedAt: entry.fetchedAt,
      };
      await prisma.pullRequestCache.upsert({
        where: whereRef(ref),
        create: { ...whereRef(ref).owner_repo_number, ...values },
        update: values,
      });
    },

    async touch(ref, fetchedAt) {
      await prisma.pullRequestCache.update({ where: whereRef(ref), data: { fetchedAt } });
    },
  };
}
