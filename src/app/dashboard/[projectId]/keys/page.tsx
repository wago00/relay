"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { KeyCreatedModal } from "@/components/key-created-modal";

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  rateLimitPerMinute: number;
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

export default function KeysPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [name, setName] = useState("");
  const [rateLimitPerMinute, setRateLimitPerMinute] = useState(60);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  async function load() {
    const res = await fetch(`/api/projects/${projectId}/keys?includeRevoked=true`);
    const data = await res.json();
    setKeys(data.keys ?? []);
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      const res = await fetch(`/api/projects/${projectId}/keys?includeRevoked=true`);
      const data = await res.json();
      if (!cancelled) {
        setKeys(data.keys ?? []);
        setLoading(false);
      }
    }
    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);

    const res = await fetch(`/api/projects/${projectId}/keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, rateLimitPerMinute }),
    });

    setCreating(false);

    if (res.ok) {
      const data = await res.json();
      setNewKey(data.apiKey.key);
      setName("");
      load();
    }
  }

  async function handleRevoke(id: string) {
    if (!confirm("Revoke this API key?")) return;
    await fetch(`/api/projects/${projectId}/keys/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      <h2 className="mb-6 text-xl font-semibold">API Keys</h2>

      {newKey && <KeyCreatedModal apiKey={newKey} onClose={() => setNewKey(null)} />}

      <form
        onSubmit={handleCreate}
        className="mb-8 flex flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-5 sm:flex-row sm:items-end dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex-1">
          <label className="mb-1 block text-sm">Key name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Production"
            className="w-full rounded-md border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            required
          />
        </div>
        <div className="w-40">
          <label className="mb-1 block text-sm">Rate limit (rpm)</label>
          <input
            type="number"
            value={rateLimitPerMinute}
            onChange={(e) => setRateLimitPerMinute(Number(e.target.value))}
            min={1}
            max={10000}
            className="w-full rounded-md border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>
        <button
          type="submit"
          disabled={creating}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900"
        >
          {creating ? "Creating..." : "Create key"}
        </button>
      </form>

      <div className="mb-4 rounded-lg border bg-zinc-50 p-4 text-sm dark:bg-zinc-900">
        <p className="font-medium">Usage</p>
        <code className="mt-1 block text-xs text-zinc-600 dark:text-zinc-400">
          POST /v1/{"{connector-slug}"}/{"{upstream-path}"} — Authorization: Bearer sk_flowy_...
        </code>
      </div>

      {loading ? (
        <p className="text-sm text-zinc-500">Loading...</p>
      ) : keys.length === 0 ? (
        <p className="text-sm text-zinc-500">No API keys yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-zinc-500">
              <th className="pb-2">Name</th>
              <th className="pb-2">Prefix</th>
              <th className="pb-2">Rate limit</th>
              <th className="pb-2">Status</th>
              <th className="pb-2">Last used</th>
              <th className="pb-2"></th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.id} className="border-t border-zinc-100 dark:border-zinc-800">
                <td className="py-3 font-medium">{k.name}</td>
                <td className="py-3 font-mono text-xs">{k.prefix}...</td>
                <td className="py-3">{k.rateLimitPerMinute} rpm</td>
                <td className="py-3">
                  <span className={k.isActive ? "text-green-600" : "text-zinc-400"}>
                    {k.isActive ? "Active" : "Revoked"}
                  </span>
                </td>
                <td className="py-3 text-zinc-500">
                  {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "—"}
                </td>
                <td className="py-3 text-right">
                  {k.isActive && (
                    <button onClick={() => handleRevoke(k.id)} className="text-sm text-red-600 hover:underline">
                      Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
