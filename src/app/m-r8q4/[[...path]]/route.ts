import { FINGERPRINT_PROXY_PATH } from "@/config/site";

// Same-origin proxy for the Fingerprint agent, so blockers that filter
// Fingerprint's own domains do not stop voting.
const API_ORIGIN = "https://eu.api.fpjs.io";

export async function GET(request: Request) {
  return proxy(request);
}

export async function POST(request: Request) {
  return proxy(request);
}

function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "";
}

function iidtCookie(header: string | null) {
  for (const part of header?.split(";") ?? []) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "_iidt") return rest.join("=");
  }
  return null;
}

async function proxy(request: Request) {
  const incoming = new URL(request.url);
  const target = new URL(API_ORIGIN);
  target.pathname = incoming.pathname.slice(FINGERPRINT_PROXY_PATH.length) || "/";
  target.search = incoming.search;

  const headers = new Headers(request.headers);
  headers.delete("cookie");
  headers.delete("host");

  if (request.method === "POST") {
    target.searchParams.append("ii", "custom-proxy-integration/1.0/ingress");
    const iidt = iidtCookie(request.headers.get("cookie"));
    if (iidt) headers.set("cookie", `_iidt=${iidt}`);
    headers.set("FPJS-Proxy-Secret", process.env.FPJS_PROXY_SECRET ?? "");
    headers.set("FPJS-Proxy-Client-IP", clientIp(request));
    headers.set("FPJS-Proxy-Forwarded-Host", request.headers.get("x-forwarded-host") ?? incoming.host);
  }

  try {
    const origin = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "POST" ? await request.blob() : undefined,
      cache: "no-store",
    });
    const responseHeaders = new Headers(origin.headers);
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("transfer-encoding");
    responseHeaders.delete("content-length");
    return new Response(origin.body, { status: origin.status, statusText: origin.statusText, headers: responseHeaders });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (request.method !== "POST") return new Response(message, { status: 500 });
    return Response.json(
      {
        v: "2",
        error: { code: "IntegrationFailed", message: "An identification error occurred with the custom integration." },
        requestId: `${Date.now()}.${Math.random().toString(36).slice(2, 8)}`,
        products: {},
      },
      { status: 500 },
    );
  }
}
