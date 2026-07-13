import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { validatePlatformApiKey, touchApiKeyLastUsed } from "./validate-key";
import {
  buildUpstreamHeaders,
  decryptApiKey,
  filterResponseHeaders,
  getTimeoutMs,
  getUpstreamUrl,
} from "./upstream";

export async function handleProxy(
  request: Request,
  connectorSlug: string,
  pathSegments: string[],
): Promise<Response> {
  const start = Date.now();
  const method = request.method;
  const path = `/${pathSegments.join("/")}`;
  const search = new URL(request.url).search;

  let apiKeyId: string | null = null;
  let connectorId: string | null = null;
  let statusCode = 500;
  let responseBytes = 0;
  let errorMessage: string | null = null;

  try {
    const platformKey = await validatePlatformApiKey(
      request.headers.get("authorization"),
    );

    if (!platformKey) {
      statusCode = 401;
      errorMessage = "Invalid or missing platform API key";
      return Response.json({ error: errorMessage }, { status: statusCode });
    }

    apiKeyId = platformKey.id;

    const rateLimit = await checkRateLimit(
      platformKey.id,
      platformKey.rateLimitPerMinute,
    );
    if (!rateLimit.allowed) {
      statusCode = 429;
      errorMessage = "Rate limit exceeded";
      return Response.json(
        { error: errorMessage },
        {
          status: statusCode,
          headers: {
            "X-RateLimit-Remaining": String(rateLimit.remaining),
            "Retry-After": String(rateLimit.retryAfter ?? 60),
          },
        },
      );
    }

    const connector = await prisma.connector.findFirst({
      where: {
        projectId: platformKey.projectId,
        slug: connectorSlug,
        isActive: true,
      },
    });

    if (!connector) {
      statusCode = 404;
      errorMessage = `Connector '${connectorSlug}' not found in this project`;
      return Response.json({ error: errorMessage }, { status: statusCode });
    }

    connectorId = connector.id;

    const upstreamApiKey = decryptApiKey(connector);
    const upstreamUrl = getUpstreamUrl(connector, path, search);
    const headers = buildUpstreamHeaders(request, connector, upstreamApiKey);

    const requestBody =
      method !== "GET" && method !== "HEAD" ? request.body : undefined;

    const requestBytes = requestBody
      ? Number(request.headers.get("content-length") ?? 0)
      : 0;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), getTimeoutMs());

    let upstreamResponse: Response;
    try {
      upstreamResponse = await fetch(upstreamUrl, {
        method,
        headers,
        body: requestBody,
        // @ts-expect-error duplex required for streaming body in Node fetch
        duplex: requestBody ? "half" : undefined,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    statusCode = upstreamResponse.status;
    const contentLength = upstreamResponse.headers.get("content-length");
    responseBytes = contentLength ? Number(contentLength) : 0;

    const responseHeaders = filterResponseHeaders(upstreamResponse.headers);
    responseHeaders.set("X-RateLimit-Remaining", String(rateLimit.remaining));

    const latencyMs = Date.now() - start;

    await Promise.all([
      logRequest({
        apiKeyId: platformKey.id,
        connectorId: connector.id,
        serviceSlug: connector.slug,
        method,
        path,
        statusCode,
        latencyMs,
        requestBytes,
        responseBytes,
        errorMessage: statusCode >= 400 ? `Upstream returned ${statusCode}` : null,
      }),
      touchApiKeyLastUsed(platformKey.id),
    ]);

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : "Proxy error";
    statusCode = 502;

    if (apiKeyId) {
      await logRequest({
        apiKeyId,
        connectorId,
        serviceSlug: connectorSlug,
        method,
        path,
        statusCode,
        latencyMs: Date.now() - start,
        requestBytes: 0,
        responseBytes: 0,
        errorMessage,
      });
    }

    return Response.json({ error: errorMessage }, { status: statusCode });
  }
}

async function logRequest(data: {
  apiKeyId: string;
  connectorId: string | null;
  serviceSlug: string;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  requestBytes: number;
  responseBytes: number;
  errorMessage: string | null;
}) {
  try {
    await prisma.requestLog.create({ data });
  } catch {
    // Logging should not break the proxy
  }
}
