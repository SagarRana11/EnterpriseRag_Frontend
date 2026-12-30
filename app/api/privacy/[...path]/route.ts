import { forwardJson } from "@/lib/access/proxy";
import { privacyTarget, privacyTimeout } from "@/lib/privacy/proxy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(request: Request, ctx: Ctx): Promise<Response> {
  const { path } = await ctx.params;
  const to = privacyTarget(request.method, path, new URL(request.url).searchParams);
  const response = to
    ? await forwardJson(request, to, privacyTimeout(request.method, to))
    : Response.json({ error: "not found" }, { status: 404 });
  // FR-WEBPII-01: the answers hold personal data; no browser or proxy keeps them.
  response.headers.set("cache-control", "no-store");
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
