const PUBLIC_CACHEABLE_PREFIXES = [
  "/api/services",
  "/api/packages",
  "/api/testimonials",
  "/api/knowledge",
  "/api/experts",
];

const PRIVATE_PREFIXES = [
  "/api/auth",
  "/api/users",
  "/api/orders",
  "/api/payments",
  "/api/documents",
  "/api/notifications",
  "/api/admin",
  "/api/webhooks",
  "/api/support",
];

export function isCacheablePublicRequest(request: Request): boolean {
  if (request.method !== "GET") return false;
  if (request.headers.has("Authorization")) return false;
  const path = new URL(request.url).pathname;
  if (PRIVATE_PREFIXES.some((p) => path.startsWith(p))) return false;
  return PUBLIC_CACHEABLE_PREFIXES.some((p) => path.startsWith(p));
}
