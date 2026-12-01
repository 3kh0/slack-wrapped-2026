import { cookies } from "next/headers";
import { serverConfig } from "./config";
import { seal, unseal } from "./crypto";

export type Session = { userId: string; teamId: string; token: string; app?: number; exp: number };

const COOKIE = "sw_session";
const MAX_AGE = 60 * 60 * 24 * 7;

export async function getSession(): Promise<Session | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const s = await unseal<Session>(raw, serverConfig().sessionSecret);
  return s && s.exp > Date.now() ? s : null;
}

export async function setSession(s: Omit<Session, "exp">) {
  const value = await seal({ ...s, exp: Date.now() + MAX_AGE * 1000 }, serverConfig().sessionSecret);
  (await cookies()).set(COOKIE, value, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: MAX_AGE });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}
