import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { assertProjectOwner } from "@/lib/projects";
import { patchConnectorSchema } from "@/lib/connectors/validation";

type RouteContext = { params: Promise<{ projectId: string; id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId, id } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const connector = await prisma.connector.findFirst({ where: { id, projectId } });
  if (!connector) {
    return NextResponse.json({ error: "Connector not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = patchConnectorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  if (parsed.data.slug && parsed.data.slug !== connector.slug) {
    const conflict = await prisma.connector.findUnique({
      where: { projectId_slug: { projectId, slug: parsed.data.slug } },
    });
    if (conflict) {
      return NextResponse.json({ error: "Slug already exists in this project" }, { status: 409 });
    }
  }

  const updated = await prisma.connector.update({
    where: { id },
    data: {
      ...(parsed.data.name !== undefined && { name: parsed.data.name }),
      ...(parsed.data.slug !== undefined && { slug: parsed.data.slug }),
      ...(parsed.data.baseUrl !== undefined && {
        baseUrl: parsed.data.baseUrl.replace(/\/$/, ""),
      }),
      ...(parsed.data.authType !== undefined && { authType: parsed.data.authType }),
      ...(parsed.data.authHeaderName !== undefined && {
        authHeaderName: parsed.data.authHeaderName,
      }),
      ...(parsed.data.isActive !== undefined && { isActive: parsed.data.isActive }),
      ...(parsed.data.apiKey !== undefined && {
        encryptedApiKey: encrypt(parsed.data.apiKey),
      }),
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

  return NextResponse.json({ connector: updated });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId, id } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const connector = await prisma.connector.findFirst({ where: { id, projectId } });
  if (!connector) {
    return NextResponse.json({ error: "Connector not found" }, { status: 404 });
  }

  await prisma.connector.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
