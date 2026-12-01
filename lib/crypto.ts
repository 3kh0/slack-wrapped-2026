const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function deriveKey(secret: string, usage: "aes" | "hmac"): Promise<CryptoKey> {
  if (secret.length < 16) throw new Error("SESSION_SECRET must be at least 16 characters");
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(`${usage}:${secret}`));
  return usage === "aes"
    ? crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"])
    : crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function seal(data: unknown, secret: string): Promise<string> {
  const key = await deriveKey(secret, "aes");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(data))),
  );
  return `${b64url(iv)}.${b64url(ct)}`;
}

export async function unseal<T>(token: string, secret: string): Promise<T | null> {
  try {
    const [iv, ct] = token.split(".");
    const key = await deriveKey(secret, "aes");
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64url(iv) }, key, fromB64url(ct));
    return JSON.parse(dec.decode(pt)) as T;
  } catch {
    return null;
  }
}

export async function sign(data: unknown, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(data)));
  const key = await deriveKey(secret, "hmac");
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
  return `${body}.${b64url(mac)}`;
}

export async function verify<T>(token: string, secret: string): Promise<T | null> {
  try {
    const [body, mac] = token.split(".");
    const key = await deriveKey(secret, "hmac");
    const ok = await crypto.subtle.verify("HMAC", key, fromB64url(mac), enc.encode(body));
    return ok ? (JSON.parse(dec.decode(fromB64url(body))) as T) : null;
  } catch {
    return null;
  }
}

export async function shortId(input: string, secret: string, length = 8): Promise<string> {
  const key = await deriveKey(secret, "hmac");
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`id:${input}`)));
  return b64url(mac).slice(0, length);
}
