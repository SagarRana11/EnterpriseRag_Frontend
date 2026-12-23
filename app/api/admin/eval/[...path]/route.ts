import { forwardJson } from "@/lib/access/proxy";
import { evalAdminTarget } from "@/lib/evaluation/proxy";
import { forwardUpload } from "@/lib/upload/proxy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(request: Request, ctx: Ctx): Promise<Response> {
  const { path } = await ctx.params;
  const to = evalAdminTarget(request.method, path, new URL(request.url).searchParams);
  if (!to) return Response.json({ error: "not found" }, { status: 404 });
  // The golden-set import is a file; everything else is JSON.
  if (request.method === "POST" && path[0] === "golden-sets") return forwardUpload(request, to);
  return forwardJson(request, to);
}

export const GET = handle;
export const POST = handle;
