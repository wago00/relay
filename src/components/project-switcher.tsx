"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

interface Project {
  id: string;
  name: string;
}

export function ProjectSwitcher() {
  const params = useParams();
  const router = useRouter();
  const currentProjectId = params.projectId as string | undefined;
  const [projects, setProjects] = useState<Project[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => setProjects(d.projects ?? []));
  }, []);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName }),
    });
    if (res.ok) {
      const data = await res.json();
      setProjects((p) => [...p, data.project]);
      setNewName("");
      setShowNew(false);
      router.push(`/dashboard/${data.project.id}/overview`);
    }
  }

  return (
    <div className="mb-6">
      <label className="mb-1 block text-xs font-medium text-zinc-500">Project</label>
      <select
        value={currentProjectId ?? ""}
        onChange={(e) => {
          if (e.target.value) router.push(`/dashboard/${e.target.value}/overview`);
        }}
        className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
      >
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      {showNew ? (
        <form onSubmit={createProject} className="mt-2 flex gap-1">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Project name"
            className="flex-1 rounded border px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            required
          />
          <button type="submit" className="rounded bg-zinc-900 px-2 py-1 text-xs text-white dark:bg-white dark:text-zinc-900">
            Add
          </button>
        </form>
      ) : (
        <button
          onClick={() => setShowNew(true)}
          className="mt-2 text-xs text-zinc-500 underline"
        >
          + New project
        </button>
      )}
    </div>
  );
}
