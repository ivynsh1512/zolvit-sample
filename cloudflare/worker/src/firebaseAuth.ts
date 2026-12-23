import type { Env } from "./types";

interface JWK {
  kid: string;
  kty: string;
  alg: string;
  use: string;
  n: string;
  e: string;
}

export interface FirebaseClaims {
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
  role?: string;
}

let cachedJwks: { keys: JWK[]; expiresAt: number } | null = null;

function base64UrlToUint8Array(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function decodeJsonSegment<T>(b64url: string): T {
  const bytes = base64UrlToUint8Array(b64url);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

async function getFirebaseJwks(): Promise<JWK[]> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys;
  }
  const res = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  );
  if (!res.ok) {
    throw new Error("Failed to fetch Firebase public keys");
  }
  const data = (await res.json()) as { keys: JWK[] };
  cachedJwks = { keys: data.keys || [], expiresAt: now + 3600 * 1000 };
  return cachedJwks.keys;
}

export async function verifyFirebaseIdToken(
  token: string,
  env: Env
): Promise<FirebaseClaims> {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed JWT");
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJsonSegment<{ alg: string; kid?: string }>(headerB64);
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported JWT algorithm");
  }

  const claims = decodeJsonSegment<FirebaseClaims>(payloadB64);
  const projectId = env.FIREBASE_PROJECT_ID || "wadhwani-assosiates";
  const nowSec = Math.floor(Date.now() / 1000);

  if (claims.aud !== projectId) throw new Error("Invalid audience");
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("Invalid issuer");
  }
  if (!claims.sub) throw new Error("Missing subject");
  if (claims.exp <= nowSec) throw new Error("Token expired");
  if (claims.iat > nowSec + 300) throw new Error("Token issued in future");

  const keys = await getFirebaseJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    cachedJwks = null;
    throw new Error("Unknown signing key");
  }

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const sig = base64UrlToUint8Array(sigB64);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, sig, data);
  if (!valid) {
    throw new Error("Invalid token signature");
  }

  return claims;
}
