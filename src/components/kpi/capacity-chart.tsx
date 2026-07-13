"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { CapacityPoint, KpiPeriod } from "@/lib/kpi-types";

interface CapacityChartProps {
  period: KpiPeriod;
  requestsPerHour: CapacityPoint[];
  requestsPerDay: CapacityPoint[];
}

function formatHour(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
}

export function CapacityChart({ period, requestsPerHour, requestsPerDay }: CapacityChartProps) {
  const isDaily = period === "7d";
  const data = (isDaily ? requestsPerDay : requestsPerHour).map((p) => ({
    ...p,
    label: isDaily ? formatDay(p.time) : formatHour(p.time),
  }));

  const title = isDaily ? "Requests per day (last 7 days)" : "Requests per hour (last 24h)";

  if (data.length === 0) {
    return (
      <div>
        <h3 className="mb-4 text-sm font-medium text-zinc-500">{title}</h3>
        <p className="py-8 text-center text-sm text-zinc-400">No capacity data yet</p>
      </div>
    );
  }

  return (
    <div>
      <h3 className="mb-4 text-sm font-medium text-zinc-500">{title}</h3>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={20} />
          <YAxis tick={{ fontSize: 11 }} width={40} />
          <Tooltip />
          <Bar dataKey="count" fill="#71717a" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
