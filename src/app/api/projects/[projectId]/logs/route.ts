import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/db";
import { assertProjectOwner } from "@/lib/projects";

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 20)));
  const serviceSlug = searchParams.get("service") ?? undefined;
  const statusFilter = searchParams.get("status");
  const skip = (page - 1) * limit;

  const apiKeys = await prisma.apiKey.findMany({
    where: { projectId },
    select: { id: true },
  });
  const apiKeyIds = apiKeys.map((k) => k.id);

  if (apiKeyIds.length === 0) {
    return NextResponse.json({ logs: [], total: 0, page, limit });
  }

  const where: {
    apiKeyId: { in: string[] };
    serviceSlug?: string;
    statusCode?: { gte?: number; lt?: number };
  } = {
    apiKeyId: { in: apiKeyIds },
  };

  if (serviceSlug) {
    where.serviceSlug = serviceSlug;
  }

  if (statusFilter === "error") {
    where.statusCode = { gte: 400 };
  } else if (statusFilter === "success") {
    where.statusCode = { lt: 400 };
  }

  const [logs, total] = await Promise.all([
    prisma.requestLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: {
        id: true,
        serviceSlug: true,
        connectorId: true,
        method: true,
        path: true,
        statusCode: true,
        latencyMs: true,
        requestBytes: true,
        responseBytes: true,
        errorMessage: true,
        createdAt: true,
      },
    }),
    prisma.requestLog.count({ where }),
  ]);

  return NextResponse.json({ logs, total, page, limit });
}
