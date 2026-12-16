import { randomBytes } from "node:crypto";

const SESSION_TTL_MS = 30 * 60 * 1000;
const sessions = new Map<string, number>();

export function getAdminPassword(): string {
  return process.env.SAFEPICK_ADMIN_PASSWORD || "1234";
}

export function issueAdminSession(password: string): string | null {
  if (password !== getAdminPassword()) return null;
  const token = randomBytes(32).toString("hex");
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

export function isValidAdminSession(token: string | undefined): boolean {
  if (!token) return false;
  const expiresAt = sessions.get(token);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    sessions.delete(token);
    return false;
  }
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  return true;
}
