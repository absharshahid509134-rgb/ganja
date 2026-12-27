import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient() {
  // Use a local fallback URL so the design preview can load even before a DB is configured.
  // Requests will fail at query time and the catalogue helper will fall back to sample content.
  const connectionString = process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@127.0.0.1:5432/still_form_studio";
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
