import { subMinutes, subHours, subDays } from "date-fns";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type {
  CapacityPoint,
  EndpointStat,
  KpiPeriod,
  KpiResponse,
  RpmPoint,
  ServiceStat,
} from "@/lib/kpi-types";

type TruncUnit = "minute" | "hour" | "day";

interface BucketRow {
  bucket: Date;
  count: bigint;
}

interface SummaryRow {
  total: bigint;
  avg_latency: number | null;
  errors: bigint;
}

interface EndpointRow {
  serviceSlug: string;
  method: string;
  path: string;
  count: bigint;
  avg_latency: number | null;
  errors: bigint;
}

interface ServiceRow {
  serviceSlug: string;
  count: bigint;
  avg_latency: number | null;
  errors: bigint;
}

function getSince(period: KpiPeriod): Date {
  const now = new Date();
  if (period === "60m") return subMinutes(now, 60);
  if (period === "24h") return subHours(now, 24);
  return subDays(now, 7);
}

function getTruncUnit(period: KpiPeriod): TruncUnit {
  if (period === "60m") return "minute";
  if (period === "24h") return "hour";
  return "day";
}

function getStepMs(unit: TruncUnit): number {
  if (unit === "minute") return 60_000;
  if (unit === "hour") return 3_600_000;
  return 86_400_000;
}

function countToRpm(count: number, unit: TruncUnit): number {
  if (unit === "minute") return count;
  if (unit === "hour") return Math.round((count / 60) * 10) / 10;
  return Math.round((count / 1440) * 100) / 100;
}

function truncateToBucket(date: Date, unit: TruncUnit): Date {
  const d = new Date(date);
  if (unit === "minute") {
    d.setSeconds(0, 0);
  } else if (unit === "hour") {
    d.setMinutes(0, 0, 0);
  } else {
    d.setHours(0, 0, 0, 0);
  }
  return d;
}

function fillEmptyBuckets(
  rows: BucketRow[],
  since: Date,
  until: Date,
  unit: TruncUnit,
): RpmPoint[] {
  const stepMs = getStepMs(unit);
  const map = new Map<number, number>();
  for (const row of rows) {
    map.set(truncateToBucket(new Date(row.bucket), unit).getTime(), Number(row.count));
  }

  const start = truncateToBucket(since, unit).getTime();
  const end = truncateToBucket(until, unit).getTime();
  const points: RpmPoint[] = [];

  for (let t = start; t <= end; t += stepMs) {
    const count = map.get(t) ?? 0;
    points.push({
      time: new Date(t).toISOString(),
      count,
      rpm: countToRpm(count, unit),
    });
  }

  return points;
}

async function getProjectApiKeyIds(projectId: string): Promise<string[]> {
  const keys = await prisma.apiKey.findMany({
    where: { projectId },
    select: { id: true },
  });
  return keys.map((k) => k.id);
}

async function getProjectRpmLimit(projectId: string): Promise<number | null> {
  const result = await prisma.apiKey.aggregate({
    where: { projectId, isActive: true },
    _max: { rateLimitPerMinute: true },
  });
  return result._max.rateLimitPerMinute;
}

async function queryBuckets(
  apiKeyIds: string[],
  since: Date,
  unit: TruncUnit,
  serviceSlug?: string,
): Promise<BucketRow[]> {
  if (apiKeyIds.length === 0) return [];

  const serviceFilter = serviceSlug
    ? Prisma.sql`AND "serviceSlug" = ${serviceSlug}`
    : Prisma.empty;

  return prisma.$queryRaw<BucketRow[]>`
    SELECT date_trunc(${unit}, "createdAt") AS bucket, COUNT(*)::bigint AS count
    FROM "RequestLog"
    WHERE "apiKeyId" IN (${Prisma.join(apiKeyIds)})
      AND "createdAt" >= ${since}
      ${serviceFilter}
    GROUP BY bucket
    ORDER BY bucket ASC
  `;
}

async function queryLiveRpm(apiKeyIds: string[], serviceSlug?: string): Promise<number> {
  if (apiKeyIds.length === 0) return 0;

  const since = subMinutes(new Date(), 1);
  const serviceFilter = serviceSlug
    ? Prisma.sql`AND "serviceSlug" = ${serviceSlug}`
    : Prisma.empty;

  const result = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS count
    FROM "RequestLog"
    WHERE "apiKeyId" IN (${Prisma.join(apiKeyIds)})
      AND "createdAt" >= ${since}
      ${serviceFilter}
  `;
  return Number(result[0]?.count ?? 0);
}

async function querySummary(
  apiKeyIds: string[],
  since: Date,
  serviceSlug?: string,
): Promise<{ totalRequests: number; avgLatencyMs: number; errorRate: number }> {
  if (apiKeyIds.length === 0) {
    return { totalRequests: 0, avgLatencyMs: 0, errorRate: 0 };
  }

  const serviceFilter = serviceSlug
    ? Prisma.sql`AND "serviceSlug" = ${serviceSlug}`
    : Prisma.empty;

  const result = await prisma.$queryRaw<SummaryRow[]>`
    SELECT
      COUNT(*)::bigint AS total,
      AVG("latencyMs")::float AS avg_latency,
      COUNT(*) FILTER (WHERE "statusCode" >= 400)::bigint AS errors
    FROM "RequestLog"
    WHERE "apiKeyId" IN (${Prisma.join(apiKeyIds)})
      AND "createdAt" >= ${since}
      ${serviceFilter}
  `;

  const row = result[0];
  const total = Number(row?.total ?? 0);
  const errors = Number(row?.errors ?? 0);

  return {
    totalRequests: total,
    avgLatencyMs: total > 0 ? Math.round(row?.avg_latency ?? 0) : 0,
    errorRate: total > 0 ? Math.round((errors / total) * 1000) / 10 : 0,
  };
}

async function queryByService(
  apiKeyIds: string[],
  since: Date,
  serviceSlug?: string,
): Promise<ServiceStat[]> {
  if (apiKeyIds.length === 0) return [];

  const serviceFilter = serviceSlug
    ? Prisma.sql`AND "serviceSlug" = ${serviceSlug}`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<ServiceRow[]>`
    SELECT
      "serviceSlug",
      COUNT(*)::bigint AS count,
      AVG("latencyMs")::float AS avg_latency,
      COUNT(*) FILTER (WHERE "statusCode" >= 400)::bigint AS errors
    FROM "RequestLog"
    WHERE "apiKeyId" IN (${Prisma.join(apiKeyIds)})
      AND "createdAt" >= ${since}
      ${serviceFilter}
    GROUP BY "serviceSlug"
    ORDER BY count DESC
  `;

  return rows.map((row) => {
    const count = Number(row.count);
    const errors = Number(row.errors);
    return {
      slug: row.serviceSlug,
      count,
      avgLatencyMs: Math.round(row.avg_latency ?? 0),
      errorRate: count > 0 ? Math.round((errors / count) * 1000) / 10 : 0,
    };
  });
}

async function queryByEndpoint(
  apiKeyIds: string[],
  since: Date,
  limit = 20,
  serviceSlug?: string,
): Promise<EndpointStat[]> {
  if (apiKeyIds.length === 0) return [];

  const serviceFilter = serviceSlug
    ? Prisma.sql`AND "serviceSlug" = ${serviceSlug}`
    : Prisma.empty;

  const rows = await prisma.$queryRaw<EndpointRow[]>`
    SELECT
      "serviceSlug",
      "method",
      "path",
      COUNT(*)::bigint AS count,
      AVG("latencyMs")::float AS avg_latency,
      COUNT(*) FILTER (WHERE "statusCode" >= 400)::bigint AS errors
    FROM "RequestLog"
    WHERE "apiKeyId" IN (${Prisma.join(apiKeyIds)})
      AND "createdAt" >= ${since}
      ${serviceFilter}
    GROUP BY "serviceSlug", "method", "path"
    ORDER BY count DESC
    LIMIT ${limit}
  `;

  return rows.map((row) => {
    const count = Number(row.count);
    const errors = Number(row.errors);
    return {
      connectorSlug: row.serviceSlug,
      method: row.method,
      path: row.path,
      count,
      avgLatencyMs: Math.round(row.avg_latency ?? 0),
      errorRate: count > 0 ? Math.round((errors / count) * 1000) / 10 : 0,
    };
  });
}

function emptyKpiResponse(period: KpiPeriod): KpiResponse {
  return {
    period,
    liveRpm: 0,
    peakRpm: 0,
    avgRpm: 0,
    rpmLimit: null,
    rpmSeries: [],
    requestsPerHour: [],
    requestsPerDay: [],
    byEndpoint: [],
    totalRequests: 0,
    avgLatencyMs: 0,
    errorRate: 0,
    byService: [],
  };
}

export async function getKpiData(
  projectId: string,
  period: KpiPeriod = "60m",
  serviceSlug?: string,
): Promise<KpiResponse> {
  const apiKeyIds = await getProjectApiKeyIds(projectId);
  if (apiKeyIds.length === 0) {
    return emptyKpiResponse(period);
  }

  const now = new Date();
  const since = getSince(period);
  const truncUnit = getTruncUnit(period);

  const [
    liveRpm,
    rpmLimit,
    summary,
    bucketRows,
    hourlyRows,
    dailyRows,
    byService,
    byEndpoint,
  ] = await Promise.all([
    queryLiveRpm(apiKeyIds, serviceSlug),
    getProjectRpmLimit(projectId),
    querySummary(apiKeyIds, since, serviceSlug),
    queryBuckets(apiKeyIds, since, truncUnit, serviceSlug),
    queryBuckets(apiKeyIds, subHours(now, 24), "hour", serviceSlug),
    queryBuckets(apiKeyIds, subDays(now, 7), "day", serviceSlug),
    queryByService(apiKeyIds, since, serviceSlug),
    queryByEndpoint(apiKeyIds, since, 20, serviceSlug),
  ]);

  const rpmSeries = fillEmptyBuckets(bucketRows, since, now, truncUnit);
  const peakRpm = rpmSeries.reduce((max, p) => Math.max(max, p.rpm), 0);

  const periodMinutes = period === "60m" ? 60 : period === "24h" ? 1440 : 10080;
  const avgRpm =
    summary.totalRequests > 0
      ? Math.round((summary.totalRequests / periodMinutes) * 100) / 100
      : 0;

  const requestsPerHour: CapacityPoint[] = fillEmptyBuckets(
    hourlyRows,
    subHours(now, 24),
    now,
    "hour",
  ).map(({ time, count }) => ({ time, count }));

  const requestsPerDay: CapacityPoint[] = fillEmptyBuckets(
    dailyRows,
    subDays(now, 7),
    now,
    "day",
  ).map(({ time, count }) => ({ time, count }));

  return {
    period,
    liveRpm,
    peakRpm,
    avgRpm,
    rpmLimit,
    rpmSeries,
    requestsPerHour,
    requestsPerDay,
    byEndpoint,
    ...summary,
    byService,
  };
}
