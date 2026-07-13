import { handleProxy } from "@/lib/proxy/handler";

type RouteContext = {
  params: Promise<{ service: string; path: string[] }>;
};

async function proxyHandler(request: Request, context: RouteContext) {
  const { service, path } = await context.params;
  return handleProxy(request, service, path ?? []);
}

export const GET = proxyHandler;
export const POST = proxyHandler;
export const PUT = proxyHandler;
export const PATCH = proxyHandler;
export const DELETE = proxyHandler;
export const HEAD = proxyHandler;
export const OPTIONS = proxyHandler;
