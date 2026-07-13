import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";

export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const random = randomBytes(24).toString("hex");
  const key = `sk_flowy_${random}`;
  const prefix = key.slice(0, 16);
  const hash = bcrypt.hashSync(key, 10);
  return { key, prefix, hash };
}

export function verifyApiKey(key: string, hash: string): boolean {
  return bcrypt.compareSync(key, hash);
}
