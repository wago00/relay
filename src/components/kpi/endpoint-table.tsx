import type { EndpointStat } from "@/lib/kpi-types";

interface EndpointTableProps {
  endpoints: EndpointStat[];
}

export function EndpointTable({ endpoints }: EndpointTableProps) {
  if (endpoints.length === 0) {
    return <p className="text-sm text-zinc-400">No endpoint data yet</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-zinc-500">
            <th className="pb-2">Endpoint</th>
            <th className="pb-2">Requests</th>
            <th className="pb-2">Latency</th>
            <th className="pb-2">Errors</th>
          </tr>
        </thead>
        <tbody>
          {endpoints.map((ep) => (
            <tr
              key={`${ep.connectorSlug}-${ep.method}-${ep.path}`}
              className="border-t border-zinc-100 dark:border-zinc-800"
            >
              <td className="py-2">
                <span className="mr-2 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs dark:bg-zinc-800">
                  {ep.connectorSlug}
                </span>
                <span className="font-mono text-xs">
                  {ep.method} {ep.path}
                </span>
              </td>
              <td className="py-2">{ep.count}</td>
              <td className="py-2">{ep.avgLatencyMs}ms</td>
              <td className="py-2">{ep.errorRate}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
