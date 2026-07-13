"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Card } from "@/components/card";
import { RpmGauge } from "@/components/kpi/rpm-gauge";
import { RpmLineChart } from "@/components/kpi/rpm-line-chart";
import { CapacityChart } from "@/components/kpi/capacity-chart";
import { EndpointTable } from "@/components/kpi/endpoint-table";
import type { KpiPeriod, KpiResponse } from "@/lib/kpi-types";

const PERIODS: { value: KpiPeriod; label: string }[] = [
  { value: "60m", label: "60 min" },
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
];

export default function OverviewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [period, setPeriod] = useState<KpiPeriod>("60m");
  const [kpi, setKpi] = useState<KpiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchKpi = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/kpi?period=${period}`);
    const data = await res.json();
    setKpi(data);
    setLoading(false);
  }, [projectId, period]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const res = await fetch(`/api/projects/${projectId}/kpi?period=${period}`);
      const data = await res.json();
      if (!cancelled) {
        setKpi(data);
        setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [projectId, period]);

  useEffect(() => {
    if (period !== "60m") return;

    const interval = setInterval(() => {
      void fetchKpi();
    }, 15_000);

    return () => clearInterval(interval);
  }, [period, fetchKpi]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Overview</h2>
        <div className="flex rounded-md border border-zinc-200 dark:border-zinc-700">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`px-3 py-1.5 text-sm transition-colors ${
                period === p.value
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                  : "text-zinc-600 hover:bg-zinc-50 dark:text-zinc-400 dark:hover:bg-zinc-900"
              } ${p.value === "60m" ? "rounded-l-md" : ""} ${p.value === "7d" ? "rounded-r-md" : ""}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !kpi ? (
        <p className="text-sm text-zinc-500">Loading...</p>
      ) : kpi ? (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <h3 className="mb-2 text-sm font-medium text-zinc-500">Live RPM</h3>
              <RpmGauge
                liveRpm={kpi.liveRpm}
                rpmLimit={kpi.rpmLimit}
                peakRpm={kpi.peakRpm}
                avgRpm={kpi.avgRpm}
              />
            </div>
            <div className="rounded-lg border border-zinc-200 bg-white p-5 lg:col-span-2 dark:border-zinc-800 dark:bg-zinc-950">
              <h3 className="mb-2 text-sm font-medium text-zinc-500">RPM over time</h3>
              <RpmLineChart data={kpi.rpmSeries} period={period} />
            </div>
          </div>

          <div className="mt-6 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <CapacityChart
              period={period}
              requestsPerHour={kpi.requestsPerHour}
              requestsPerDay={kpi.requestsPerDay}
            />
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card title="Total Requests" value={kpi.totalRequests} subtitle={period} />
            <Card title="Avg Latency" value={`${kpi.avgLatencyMs}ms`} />
            <Card title="Error Rate" value={`${kpi.errorRate}%`} />
            <Card title="Active Connectors" value={kpi.byService.length} />
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <h3 className="mb-4 text-sm font-medium text-zinc-500">By connector</h3>
              {kpi.byService.length === 0 ? (
                <p className="text-sm text-zinc-400">No requests yet</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-zinc-500">
                      <th className="pb-2">Slug</th>
                      <th className="pb-2">Requests</th>
                      <th className="pb-2">Latency</th>
                      <th className="pb-2">Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {kpi.byService.map((s) => (
                      <tr key={s.slug} className="border-t border-zinc-100 dark:border-zinc-800">
                        <td className="py-2 font-medium">{s.slug}</td>
                        <td className="py-2">{s.count}</td>
                        <td className="py-2">{s.avgLatencyMs}ms</td>
                        <td className="py-2">{s.errorRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <h3 className="mb-4 text-sm font-medium text-zinc-500">Top endpoints</h3>
              <EndpointTable endpoints={kpi.byEndpoint} />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
