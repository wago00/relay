export type KpiPeriod = "60m" | "24h" | "7d";

export interface RpmPoint {
  time: string;
  rpm: number;
  count: number;
}

export interface CapacityPoint {
  time: string;
  count: number;
}

export interface EndpointStat {
  connectorSlug: string;
  method: string;
  path: string;
  count: number;
  avgLatencyMs: number;
  errorRate: number;
}

export interface ServiceStat {
  slug: string;
  count: number;
  avgLatencyMs: number;
  errorRate: number;
}

export interface KpiResponse {
  period: KpiPeriod;
  liveRpm: number;
  peakRpm: number;
  avgRpm: number;
  rpmLimit: number | null;
  rpmSeries: RpmPoint[];
  requestsPerHour: CapacityPoint[];
  requestsPerDay: CapacityPoint[];
  byEndpoint: EndpointStat[];
  totalRequests: number;
  avgLatencyMs: number;
  errorRate: number;
  byService: ServiceStat[];
}

export const KPI_PERIODS: KpiPeriod[] = ["60m", "24h", "7d"];

export function isKpiPeriod(value: string): value is KpiPeriod {
  return KPI_PERIODS.includes(value as KpiPeriod);
}
