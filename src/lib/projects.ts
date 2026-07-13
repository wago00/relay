import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";

export async function assertProjectOwner(projectId: string, userId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
    select: { id: true, name: true, description: true },
  });

  if (!project) {
    return {
      project: null,
      error: NextResponse.json({ error: "Project not found" }, { status: 404 }),
    };
  }

  return { project, error: null };
}
