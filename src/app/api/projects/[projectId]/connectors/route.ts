import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { assertProjectOwner } from "@/lib/projects";
import { createConnectorSchema } from "@/lib/connectors/validation";

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const connectors = await prisma.connector.findMany({
    where: { projectId },
    select: {
      id: true,
      name: true,
      slug: true,
      baseUrl: true,
      authType: true,
      authHeaderName: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ connectors });
}

export async function POST(request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const body = await request.json();
  const parsed = createConnectorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const existing = await prisma.connector.findUnique({
    where: { projectId_slug: { projectId, slug: parsed.data.slug } },
  });
  if (existing) {
    return NextResponse.json({ error: "Slug already exists in this project" }, { status: 409 });
  }

  const connector = await prisma.connector.create({
    data: {
      projectId,
      name: parsed.data.name,
      slug: parsed.data.slug,
      baseUrl: parsed.data.baseUrl.replace(/\/$/, ""),
      authType: parsed.data.authType,
      authHeaderName: parsed.data.authHeaderName,
      encryptedApiKey: encrypt(parsed.data.apiKey),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      baseUrl: true,
      authType: true,
      authHeaderName: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ connector }, { status: 201 });
}
