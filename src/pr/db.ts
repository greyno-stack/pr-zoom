import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { createPrismaPrCache } from "@/core/cache/prisma-pr-cache";
import type { LoadedPr } from "./load-pr";

/**
 * The app's one Prisma client. Server-side only, like github-client.ts.
 *
 * In development, Next.js re-runs modules on every save. Without the
 * globalThis stash, each save would open a new pool of database connections
 * until Postgres refuses more.
 */

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/** The PR cache the app uses, stored in Postgres. */
export const prCache = createPrismaPrCache<LoadedPr>(prisma);
