import path from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig } from "@prisma/config";

// .env vive en la raíz del monorepo, no en packages/db.
loadEnv({ path: path.join(__dirname, "..", "..", ".env") });

export default defineConfig({
  schema: path.join(__dirname, "prisma", "schema.prisma"),
  migrations: {
    path: path.join(__dirname, "prisma", "migrations"),
  },
  // Solo para Migrate/introspección. El runtime (PrismaClient) recibe su
  // propia conexión vía @prisma/adapter-pg — ver src/index.ts.
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
