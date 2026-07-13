import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { Sidebar } from "@/components/sidebar";
import { SignOutButton } from "@/components/sign-out-button";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const projects = await prisma.project.findMany({
    where: { userId: session.user.id },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 1,
  });

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <p className="text-sm text-zinc-500">{session.user.email}</p>
          <SignOutButton />
        </header>
        <main className="flex-1 p-6">
          {projects.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <p className="text-zinc-500">No projects yet. Create one from the sidebar.</p>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
