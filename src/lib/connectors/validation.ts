import { AuthType } from "@prisma/client";
import { z } from "zod";

export const slugRegex = /^[a-z0-9-]+$/;

export const createConnectorSchema = z
  .object({
    name: z.string().min(1).max(100),
    slug: z.string().regex(slugRegex, "Slug must match ^[a-z0-9-]+$"),
    baseUrl: z.string().url(),
    authType: z.nativeEnum(AuthType),
    authHeaderName: z.string().min(1).optional(),
    apiKey: z.string().min(1),
  })
  .refine((data) => data.authType !== AuthType.HEADER || !!data.authHeaderName, {
    message: "authHeaderName is required when authType is HEADER",
    path: ["authHeaderName"],
  });

export const patchConnectorSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z.string().regex(slugRegex).optional(),
  baseUrl: z.string().url().optional(),
  authType: z.nativeEnum(AuthType).optional(),
  authHeaderName: z.string().min(1).nullable().optional(),
  apiKey: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});

export function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}
