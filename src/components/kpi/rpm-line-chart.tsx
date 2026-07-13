"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { KpiPeriod, RpmPoint } from "@/lib/kpi-types";

interface RpmLineChartProps {
  data: RpmPoint[];
  period: KpiPeriod;
}

function formatTime(iso: string, period: KpiPeriod): string {
  const d = new Date(iso);
  if (period === "60m") {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  if (period === "24h") {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function RpmLineChart({ data, period }: RpmLineChartProps) {
  if (data.length === 0) {
    return <p className="py-12 text-center text-sm text-zinc-400">No RPM data yet</p>;
  }

  const chartData = data.map((p) => ({
    ...p,
    label: formatTime(p.time, period),
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11 }}
          interval="preserveStartEnd"
          minTickGap={30}
        />
        <YAxis tick={{ fontSize: 11 }} width={40} />
        <Tooltip
          formatter={(value, name) => {
            if (name === "rpm") return [`${value} RPM`, "RPM"];
            return [value, name];
          }}
          labelFormatter={(label) => String(label)}
        />
        <Line
          type="monotone"
          dataKey="rpm"
          stroke="#18181b"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
