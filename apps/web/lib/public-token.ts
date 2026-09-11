import { createHash, randomBytes } from "node:crypto";

/** Token de 256 bits en base64url; solo se guarda su hash sha256. */
export function generateToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
