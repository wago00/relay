/**
 * Migrates legacy User-scoped tables to Project-scoped schema.
 * Usage: npx tsx scripts/migrate-to-projects.ts [--dry-run]
 */
import { PrismaClient } from "@prisma/client";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

const prisma = new PrismaClient();
const dryRun = process.argv.includes("--dry-run");

const ALGORITHM = "aes-256-gcm";

function getKey(): Buffer {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) throw new Error("ENCRYPTION_KEY is not set");
  return scryptSync(secret, "flowy-salt", 32);
}

function decryptLegacy(payload: string): string {
  const [ivHex, authTagHex, data] = payload.split(":");
  if (!ivHex || !authTagHex || !data) throw new Error("Invalid encrypted payload");
  const key = getKey();
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  let decrypted = decipher.update(data, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

function encryptApiKey(plaintext: string): string {
  const iv = randomBytes(16);
  const key = getKey();
  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
}

function extractApiKey(encryptedCredentials: string): string {
  const decrypted = decryptLegacy(encryptedCredentials);
  try {
    const parsed = JSON.parse(decrypted) as { apiKey?: string };
    return parsed.apiKey ?? decrypted;
  } catch {
    return decrypted;
  }
}

function mapAuthType(raw: string): string {
  const n = raw.toLowerCase();
  if (n === "bearer") return "BEARER";
  if (n === "header") return "HEADER";
  if (n === "basic") return "BASIC";
  return "NONE";
}

async function tableExists(table: string): Promise<boolean> {
  const result = await prisma.$queryRaw<{ exists: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ${table}
    ) AS exists
  `;
  return result[0]?.exists ?? false;
}

async function main() {
  const hasLegacy = await tableExists("ServiceConnector");
  const hasProject = await tableExists("Project");

  if (!hasLegacy) {
    console.log("No legacy tables — skip migration.");
    return;
  }

  if (hasProject) {
    const count = await prisma.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*)::bigint AS count FROM "Project"`;
    if (Number(count[0]?.count ?? 0) > 0) {
      console.log("Project table already populated — skip migration.");
      return;
    }
  }

  console.log(dryRun ? "=== DRY RUN ===" : "=== MIGRATING ===");

  const users = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "User"`;
  const legacyConnectors = await prisma.$queryRaw<
    Array<{
      id: string;
      userId: string;
      slug: string;
      name: string;
      baseUrl: string;
      authType: string;
      authHeaderName: string | null;
      encryptedCredentials: string;
      isActive: boolean;
      createdAt: Date;
      updatedAt: Date;
    }>
  >`SELECT * FROM "ServiceConnector"`;

  const legacyKeys = await prisma.$queryRaw<
    Array<{
      id: string;
      userId: string;
      name: string;
      keyHash: string;
      prefix: string;
      rateLimitRpm: number;
      isActive: boolean;
      createdAt: Date;
      updatedAt: Date;
    }>
  >`SELECT * FROM "PlatformApiKey"`;

  const legacyLogs = await prisma.$queryRaw<
    Array<{ id: string; apiKeyId: string; serviceSlug: string }>
  >`SELECT id, "apiKeyId", "serviceSlug" FROM "RequestLog"`;

  const userProjectMap = new Map<string, string>();
  const connectorByProjectSlug = new Map<string, string>();

  let projectsCreated = 0;
  let connectorsMigrated = 0;
  let apiKeysMigrated = 0;
  let logsBackfilled = 0;

  if (!dryRun) {
    await prisma.$executeRawUnsafe(`CREATE TYPE "AuthType" AS ENUM ('BEARER', 'HEADER', 'BASIC', 'NONE')`).catch(() => {});
    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS "Project" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "description" TEXT,
        "userId" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
      )
    `;
    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS "Connector" (
        "id" TEXT NOT NULL,
        "projectId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "slug" TEXT NOT NULL,
        "baseUrl" TEXT NOT NULL,
        "authType" "AuthType" NOT NULL,
        "authHeaderName" TEXT,
        "encryptedApiKey" TEXT NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Connector_pkey" PRIMARY KEY ("id")
      )
    `;
    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS "ApiKey" (
        "id" TEXT NOT NULL,
        "projectId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "keyHash" TEXT NOT NULL,
        "prefix" TEXT NOT NULL,
        "rateLimitPerMinute" INTEGER NOT NULL DEFAULT 60,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "lastUsedAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
      )
    `;
    await prisma.$executeRaw`ALTER TABLE "RequestLog" ADD COLUMN IF NOT EXISTS "connectorId" TEXT`;
  }

  for (const user of users) {
    const projectId = `mproj_${user.id}`;
    userProjectMap.set(user.id, projectId);
    projectsCreated++;
    if (!dryRun) {
      await prisma.$executeRaw`
        INSERT INTO "Project" ("id", "name", "userId", "createdAt", "updatedAt")
        VALUES (${projectId}, 'Default', ${user.id}, NOW(), NOW())
        ON CONFLICT ("id") DO NOTHING
      `;
    }
  }

  for (const conn of legacyConnectors) {
    const projectId = userProjectMap.get(conn.userId);
    if (!projectId) continue;
    connectorsMigrated++;
    const encryptedApiKey = encryptApiKey(extractApiKey(conn.encryptedCredentials));
    const authType = mapAuthType(conn.authType);
    connectorByProjectSlug.set(`${projectId}:${conn.slug}`, conn.id);
    if (!dryRun) {
      await prisma.$executeRaw`
        INSERT INTO "Connector" (
          "id", "projectId", "name", "slug", "baseUrl", "authType",
          "authHeaderName", "encryptedApiKey", "isActive", "createdAt", "updatedAt"
        ) VALUES (
          ${conn.id}, ${projectId}, ${conn.name}, ${conn.slug}, ${conn.baseUrl},
          ${authType}::"AuthType", ${conn.authHeaderName}, ${encryptedApiKey},
          ${conn.isActive}, ${conn.createdAt}, ${conn.updatedAt}
        ) ON CONFLICT ("id") DO NOTHING
      `;
    }
  }

  for (const key of legacyKeys) {
    const projectId = userProjectMap.get(key.userId);
    if (!projectId) continue;
    apiKeysMigrated++;
    if (!dryRun) {
      await prisma.$executeRaw`
        INSERT INTO "ApiKey" (
          "id", "projectId", "name", "keyHash", "prefix",
          "rateLimitPerMinute", "isActive", "createdAt", "updatedAt"
        ) VALUES (
          ${key.id}, ${projectId}, ${key.name}, ${key.keyHash}, ${key.prefix},
          ${key.rateLimitRpm}, ${key.isActive}, ${key.createdAt}, ${key.updatedAt}
        ) ON CONFLICT ("id") DO NOTHING
      `;
    }
  }

  for (const log of legacyLogs) {
    const key = legacyKeys.find((k) => k.id === log.apiKeyId);
    if (!key) continue;
    const projectId = userProjectMap.get(key.userId);
    if (!projectId) continue;
    const connectorId = connectorByProjectSlug.get(`${projectId}:${log.serviceSlug}`) ?? null;
    logsBackfilled++;
    if (!dryRun && connectorId) {
      await prisma.$executeRaw`
        UPDATE "RequestLog" SET "connectorId" = ${connectorId} WHERE id = ${log.id}
      `;
    }
  }

  if (!dryRun) {
    await prisma.$executeRaw`DROP TABLE IF EXISTS "ServiceConnector" CASCADE`;
    await prisma.$executeRaw`DROP TABLE IF EXISTS "PlatformApiKey" CASCADE`;
  }

  console.log(`
Migration summary:
  users:              ${users.length}
  projects created:   ${projectsCreated}
  connectors migrated: ${connectorsMigrated}
  apiKeys migrated:   ${apiKeysMigrated}
  logs backfilled:    ${logsBackfilled}
  dryRun:             ${dryRun}
`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
