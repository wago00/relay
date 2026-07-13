"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ConnectorFilter } from "@/components/connector-filter";
import { useServiceFilter } from "@/hooks/use-service-filter";

interface LogEntry {
  id: string;
  serviceSlug: string;
  connectorId: string | null;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  errorMessage: string | null;
  createdAt: string;
}

function LogsContent() {
  const { projectId } = useParams<{ projectId: string }>();
  const { service, setService } = useServiceFilter();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (service) params.set("service", service);
      if (status) params.set("status", status);

      const res = await fetch(`/api/projects/${projectId}/logs?${params}`);
      const data = await res.json();
      if (cancelled) return;
      setLogs(data.logs ?? []);
      setTotal(data.total ?? 0);
      setLoading(false);
    }

    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [projectId, page, service, status]);

  const totalPages = Math.ceil(total / 20);

  function handleServiceChange(slug: string) {
    setService(slug);
    setPage(1);
  }

  return (
    <div>
      <h2 className="mb-6 text-xl font-semibold">Request Logs</h2>

      <div className="mb-4 flex gap-3">
        <ConnectorFilter
          projectId={projectId}
          value={service}
          onChange={handleServiceChange}
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-md border px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="">All statuses</option>
          <option value="success">Success (&lt;400)</option>
          <option value="error">Errors (&gt;=400)</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-zinc-500">Loading...</p>
      ) : logs.length === 0 ? (
        <p className="text-sm text-zinc-500">No logs yet.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-zinc-500">
                  <th className="pb-2">Time</th>
                  <th className="pb-2">Connector</th>
                  <th className="pb-2">Method</th>
                  <th className="pb-2">Path</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Latency</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-t border-zinc-100 dark:border-zinc-800">
                    <td className="py-2 text-zinc-500">{new Date(log.createdAt).toLocaleString()}</td>
                    <td className="py-2 font-medium">{log.serviceSlug}</td>
                    <td className="py-2">{log.method}</td>
                    <td className="max-w-xs truncate py-2 font-mono text-xs">{log.path}</td>
                    <td className={`py-2 ${log.statusCode >= 400 ? "text-red-600" : "text-green-600"}`}>
                      {log.statusCode}
                    </td>
                    <td className="py-2">{log.latencyMs}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex items-center gap-3">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-3 py-1 text-sm disabled:opacity-50">
                Previous
              </button>
              <span className="text-sm text-zinc-500">Page {page} of {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border px-3 py-1 text-sm disabled:opacity-50">
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function LogsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading...</p>}>
      <LogsContent />
    </Suspense>
  );
}
