import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth-utils";
import { assertProjectOwner } from "@/lib/projects";
import { getKpiData } from "@/lib/kpi";
import { isKpiPeriod } from "@/lib/kpi-types";

type RouteContext = { params: Promise<{ projectId: string }> };

const querySchema = z.object({
  period: z.enum(["60m", "24h", "7d"]).default("60m"),
});

export async function GET(request: Request, context: RouteContext) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { projectId } = await context.params;
  const { error: projectError } = await assertProjectOwner(projectId, session!.user.id);
  if (projectError) return projectError;

  const { searchParams } = new URL(request.url);
  const periodParam = searchParams.get("period") ?? "60m";
  const parsed = querySchema.safeParse({
    period: isKpiPeriod(periodParam) ? periodParam : "60m",
  });

  const kpi = await getKpiData(projectId, parsed.success ? parsed.data.period : "60m");

  return NextResponse.json(kpi);
}
