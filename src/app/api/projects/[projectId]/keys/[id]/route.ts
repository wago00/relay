import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/db";
import { assertProjectOwner } from "@/lib/projects";

type RouteContext = { params: Promise<{ projectId: string; id: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId, id } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const apiKey = await prisma.apiKey.findFirst({ where: { id, projectId } });
  if (!apiKey) {
    return NextResponse.json({ error: "API key not found" }, { status: 404 });
  }

  await prisma.apiKey.update({
    where: { id },
    data: { isActive: false },
  });

  return NextResponse.json({ success: true });
}
