"use client";

import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { ProjectSwitcher } from "@/components/project-switcher";

const navItems = [
  { segment: "overview", label: "Overview" },
  { segment: "connectors", label: "Connectors" },
  { segment: "keys", label: "API Keys" },
  { segment: "logs", label: "Logs" },
];

const SERVICE_FILTER_SEGMENTS = new Set(["overview", "logs"]);

function SidebarNav() {
  const pathname = usePathname();
  const params = useParams();
  const searchParams = useSearchParams();
  const projectId = params.projectId as string | undefined;
  const service = searchParams.get("service");

  return (
    <>
      <ProjectSwitcher />
      {projectId && (
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const baseHref = `/dashboard/${projectId}/${item.segment}`;
            const href =
              service && SERVICE_FILTER_SEGMENTS.has(item.segment)
                ? `${baseHref}?service=${encodeURIComponent(service)}`
                : baseHref;
            const active = pathname === baseHref;
            return (
              <Link
                key={baseHref}
                href={href}
                className={`rounded-md px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </>
  );
}

export function Sidebar() {
  return (
    <aside className="w-56 shrink-0 border-r border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mb-4">
        <h1 className="text-lg font-semibold">Relay</h1>
        <p className="text-xs text-zinc-500">API observability</p>
      </div>
      <SidebarNav />
    </aside>
  );
}
