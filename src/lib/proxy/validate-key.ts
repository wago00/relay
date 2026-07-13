import { prisma } from "@/lib/db";
import { verifyApiKey } from "@/lib/api-keys";
import type { ApiKey } from "@prisma/client";

export async function validatePlatformApiKey(
  authHeader: string | null,
): Promise<ApiKey | null> {
  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }

  const key = authHeader.slice(7).trim();
  if (!key.startsWith("sk_flowy_")) {
    return null;
  }

  const prefix = key.slice(0, 16);
  const candidates = await prisma.apiKey.findMany({
    where: { prefix, isActive: true },
  });

  for (const candidate of candidates) {
    if (verifyApiKey(key, candidate.keyHash)) {
      return candidate;
    }
  }

  return null;
}

export async function touchApiKeyLastUsed(apiKeyId: string): Promise<void> {
  try {
    await prisma.apiKey.update({
      where: { id: apiKeyId },
      data: { lastUsedAt: new Date() },
    });
  } catch {
    // non-blocking
  }
}
