import type { Env } from "./security";

export function buildOriginRequest(request: Request, env: Env, requestId: string): Request {
  const incomingUrl = new URL(request.url);
  const originBase = new URL(env.API_ORIGIN);
  const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, originBase);

  const headers = new Headers(request.headers);
  headers.set("X-Request-ID", requestId);
  headers.set("X-Forwarded-Host", incomingUrl.host);
  headers.set("X-Forwarded-Proto", "https");

  return new Request(targetUrl.toString(), {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });
}
