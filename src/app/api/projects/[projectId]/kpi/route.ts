import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth-utils";
import { assertProjectOwner } from "@/lib/projects";
import { getKpiData } from "@/lib/kpi";
import { isKpiPeriod } from "@/lib/kpi-types";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ projectId: string }> };

const querySchema = z.object({
  period: z.enum(["60m", "24h", "7d"]).default("60m"),
  service: z.string().min(1).optional(),
});

export async function GET(request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const { searchParams } = new URL(request.url);
  const periodParam = searchParams.get("period") ?? "60m";
  const serviceParam = searchParams.get("service") ?? undefined;

  const parsed = querySchema.safeParse({
    period: isKpiPeriod(periodParam) ? periodParam : "60m",
    service: serviceParam,
  });

  const period = parsed.success ? parsed.data.period : "60m";
  const service = parsed.success ? parsed.data.service : undefined;

  if (service) {
    const connector = await prisma.connector.findFirst({
      where: { projectId, slug: service },
      select: { id: true },
    });
    if (!connector) {
      return NextResponse.json({ error: "Unknown connector" }, { status: 400 });
    }
  }

  const kpi = await getKpiData(projectId, period, service);

  return NextResponse.json(kpi);
}
