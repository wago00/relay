import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";

type RouteContext = { params: Promise<{ projectId: string }> };

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: RouteContext["params"];
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { projectId } = await params;
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId: session.user.id },
  });

  if (!project) redirect("/dashboard");

  return children;
}
