"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AuthType } from "@prisma/client";
import { CONNECTOR_PRESETS } from "@/lib/connectors/registry";
import { slugifyName } from "@/lib/connectors/validation";

interface Connector {
  id: string;
  slug: string;
  name: string;
  baseUrl: string;
  authType: AuthType;
  authHeaderName: string | null;
  isActive: boolean;
}

export default function ConnectorsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [authType, setAuthType] = useState<AuthType>(AuthType.BEARER);
  const [authHeaderName, setAuthHeaderName] = useState("");
  const [apiKey, setApiKey] = useState("");

  async function load() {
    const res = await fetch(`/api/projects/${projectId}/connectors`);
    const data = await res.json();
    setConnectors(data.connectors ?? []);
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      const res = await fetch(`/api/projects/${projectId}/connectors`);
      const data = await res.json();
      if (!cancelled) {
        setConnectors(data.connectors ?? []);
        setLoading(false);
      }
    }
    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  function applyPreset(presetSlug: string) {
    const preset = CONNECTOR_PRESETS.find((p) => p.slug === presetSlug);
    if (!preset) return;
    setName(preset.name);
    setSlug(preset.slug);
    setSlugEdited(true);
    setBaseUrl(preset.baseUrl);
    setAuthType(preset.authType);
    setAuthHeaderName(preset.authHeaderName ?? "");
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const res = await fetch(`/api/projects/${projectId}/connectors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        slug,
        baseUrl,
        authType,
        authHeaderName: authType === AuthType.HEADER ? authHeaderName : undefined,
        apiKey,
      }),
    });

    setSaving(false);
    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Failed to save");
      return;
    }

    setName("");
    setSlug("");
    setSlugEdited(false);
    setBaseUrl("");
    setApiKey("");
    load();
  }

  async function handleDelete(id: string) {
    if (!confirm("Remove this connector?")) return;
    await fetch(`/api/projects/${projectId}/connectors/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      <h2 className="mb-6 text-xl font-semibold">Connectors</h2>

      <form
        onSubmit={handleAdd}
        className="mb-8 space-y-4 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">New connector</h3>
          <select
            onChange={(e) => e.target.value && applyPreset(e.target.value)}
            defaultValue=""
            className="rounded border px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="">Quick preset...</option>
            {CONNECTOR_PRESETS.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm">Name</label>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugEdited) setSlug(slugifyName(e.target.value));
              }}
              className="w-full rounded-md border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Slug (URL path)</label>
            <input
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSlugEdited(true);
              }}
              pattern="^[a-z0-9-]+$"
              className="w-full rounded-md border px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-900"
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm">Base URL</label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.example.com"
              className="w-full rounded-md border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Auth type</label>
            <select
              value={authType}
              onChange={(e) => setAuthType(e.target.value as AuthType)}
              className="w-full rounded-md border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              {Object.values(AuthType).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          {authType === AuthType.HEADER && (
            <div>
              <label className="mb-1 block text-sm">Auth header name</label>
              <input
                value={authHeaderName}
                onChange={(e) => setAuthHeaderName(e.target.value)}
                placeholder="x-api-key"
                className="w-full rounded-md border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                required
              />
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm">Upstream API key</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
              required
            />
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900"
        >
          {saving ? "Saving..." : "Create connector"}
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-zinc-500">Loading...</p>
      ) : connectors.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <p className="text-zinc-500">No connectors yet.</p>
          <p className="mt-1 text-sm text-zinc-400">Create your first connector above to start proxying requests.</p>
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-zinc-500">
              <th className="pb-2">Name</th>
              <th className="pb-2">Slug</th>
              <th className="pb-2">Base URL</th>
              <th className="pb-2">Auth</th>
              <th className="pb-2"></th>
            </tr>
          </thead>
          <tbody>
            {connectors.map((c) => (
              <tr key={c.id} className="border-t border-zinc-100 dark:border-zinc-800">
                <td className="py-3 font-medium">{c.name}</td>
                <td className="py-3 font-mono text-xs">{c.slug}</td>
                <td className="py-3 text-zinc-500">{c.baseUrl}</td>
                <td className="py-3">{c.authType}</td>
                <td className="py-3 text-right">
                  <button onClick={() => handleDelete(c.id)} className="text-sm text-red-600 hover:underline">
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
