import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/db";
import { generateApiKey } from "@/lib/api-keys";
import { assertProjectOwner } from "@/lib/projects";

type RouteContext = { params: Promise<{ projectId: string }> };

const createSchema = z.object({
  name: z.string().min(1).max(100),
  rateLimitPerMinute: z.number().int().min(1).max(10000).optional(),
});

export async function GET(request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const { searchParams } = new URL(request.url);
  const includeRevoked = searchParams.get("includeRevoked") === "true";

  const keys = await prisma.apiKey.findMany({
    where: {
      projectId,
      ...(includeRevoked ? {} : { isActive: true }),
    },
    select: {
      id: true,
      name: true,
      prefix: true,
      rateLimitPerMinute: true,
      isActive: true,
      lastUsedAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ keys });
}

export async function POST(request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const { key, prefix, hash } = generateApiKey();

  const apiKey = await prisma.apiKey.create({
    data: {
      projectId,
      name: parsed.data.name,
      keyHash: hash,
      prefix,
      rateLimitPerMinute: parsed.data.rateLimitPerMinute ?? 60,
    },
    select: {
      id: true,
      name: true,
      prefix: true,
      rateLimitPerMinute: true,
      isActive: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ apiKey: { ...apiKey, key } }, { status: 201 });
}
