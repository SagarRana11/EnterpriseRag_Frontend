import { forwardJson } from "@/lib/access/proxy";
import { draftsTarget } from "@/lib/evaluation/proxy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path?: string[] }> };

async function handle(request: Request, ctx: Ctx): Promise<Response> {
  const { path = [] } = await ctx.params;
  const to = draftsTarget(request.method, path, new URL(request.url).searchParams);
  if (!to) return Response.json({ error: "not found" }, { status: 404 });
  return forwardJson(request, to);
}

export const GET = handle;
export const POST = handle;
