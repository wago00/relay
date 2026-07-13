import type { Connector } from "@prisma/client";
import { AuthType } from "@prisma/client";
import { decrypt } from "@/lib/crypto";

const STRIP_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "authorization",
  "accept-encoding",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
]);

const STRIP_RESPONSE_HEADERS = new Set([
  "transfer-encoding",
  "connection",
  "content-encoding",
  "content-length",
]);

export function buildUpstreamHeaders(
  request: Request,
  connector: Connector,
  apiKey: string,
): Headers {
  const headers = new Headers();

  request.headers.forEach((value, key) => {
    if (!STRIP_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  if (connector.authType === AuthType.BEARER) {
    headers.set("Authorization", `Bearer ${apiKey}`);
  } else if (connector.authType === AuthType.BASIC) {
    headers.set(
      "Authorization",
      `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
    );
  } else if (connector.authType === AuthType.HEADER && connector.authHeaderName) {
    headers.set(connector.authHeaderName, apiKey);
  }

  headers.set("Accept-Encoding", "identity");

  return headers;
}

export function filterResponseHeaders(upstreamHeaders: Headers): Headers {
  const headers = new Headers();
  upstreamHeaders.forEach((value, key) => {
    if (!STRIP_RESPONSE_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });
  return headers;
}

export function decryptApiKey(connector: Connector): string {
  return decrypt(connector.encryptedApiKey);
}

export function getUpstreamUrl(
  connector: Connector,
  path: string,
  search: string,
): string {
  const base = connector.baseUrl.replace(/\/$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}${search}`;
}

export function getTimeoutMs(): number {
  return 120_000;
}
