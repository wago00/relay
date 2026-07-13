"use client";

import { useEffect, useState } from "react";

interface Connector {
  id: string;
  name: string;
  slug: string;
}

interface ConnectorFilterProps {
  projectId: string;
  value: string;
  onChange: (slug: string) => void;
}

export function ConnectorFilter({ projectId, value, onChange }: ConnectorFilterProps) {
  const [connectors, setConnectors] = useState<Connector[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const res = await fetch(`/api/projects/${projectId}/connectors`);
      const data = await res.json();
      if (!cancelled) {
        setConnectors(data.connectors ?? []);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-md border border-zinc-200 px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
    >
      <option value="">All connectors</option>
      {connectors.map((c) => (
        <option key={c.id} value={c.slug}>
          {c.name} ({c.slug})
        </option>
      ))}
    </select>
  );
}
