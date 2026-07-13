import { AuthType } from "@prisma/client";

export interface ConnectorPreset {
  name: string;
  slug: string;
  baseUrl: string;
  authType: AuthType;
  authHeaderName?: string;
}

export const CONNECTOR_PRESETS: ConnectorPreset[] = [
  {
    name: "OpenAI",
    slug: "openai",
    baseUrl: "https://api.openai.com",
    authType: AuthType.BEARER,
  },
  {
    name: "Anthropic",
    slug: "anthropic",
    baseUrl: "https://api.anthropic.com",
    authType: AuthType.HEADER,
    authHeaderName: "x-api-key",
  },
  {
    name: "Stripe",
    slug: "stripe",
    baseUrl: "https://api.stripe.com",
    authType: AuthType.BEARER,
  },
  {
    name: "SmartLead",
    slug: "smartlead",
    baseUrl: "https://server.smartlead.ai",
    authType: AuthType.HEADER,
    authHeaderName: "api_key",
  },
  {
    name: "Apollo",
    slug: "apollo",
    baseUrl: "https://api.apollo.io",
    authType: AuthType.HEADER,
    authHeaderName: "X-Api-Key",
  },
];
