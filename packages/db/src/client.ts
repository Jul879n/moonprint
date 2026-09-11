import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __app3dPrisma: PrismaClient | undefined;
}

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL no está definida");
  }
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

/** Cliente singleton: evita agotar conexiones con hot-reload en dev. */
export const prisma = globalThis.__app3dPrisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__app3dPrisma = prisma;
}
