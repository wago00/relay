import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/db";

const createSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});

export async function GET() {
  const { session, error } = await requireSession();
  if (error) return error;

  const projects = await prisma.project.findMany({
    where: { userId: session!.user.id },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { connectors: true, apiKeys: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const { session, error } = await requireSession();
  if (error) return error;

  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const project = await prisma.project.create({
    data: {
      userId: session!.user.id,
      name: parsed.data.name,
      description: parsed.data.description,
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

  return NextResponse.json({ project }, { status: 201 });
}
