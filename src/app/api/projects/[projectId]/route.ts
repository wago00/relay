import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/db";
import { assertProjectOwner } from "@/lib/projects";

type RouteContext = { params: Promise<{ projectId: string }> };

const patchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
});

export async function GET(_request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { project, error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const full = await prisma.project.findUnique({
    where: { id: project!.id },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { connectors: true, apiKeys: { where: { isActive: true } } } },
    },
  });

  return NextResponse.json({ project: full });
}

export async function PATCH(request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const project = await prisma.project.update({
    where: { id: projectId },
    data: {
      ...(parsed.data.name !== undefined && { name: parsed.data.name }),
      ...(parsed.data.description !== undefined && { description: parsed.data.description }),
    },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { connectors: true, apiKeys: true } },
    },
  });

  return NextResponse.json({ project });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  await prisma.project.delete({ where: { id: projectId } });

  return NextResponse.json({ success: true });
}
