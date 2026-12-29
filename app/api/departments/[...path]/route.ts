import { departmentsTarget, forwardJson } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(request: Request, ctx: Ctx): Promise<Response> {
  const { path } = await ctx.params;
  const to = departmentsTarget(request.method, path);
  if (!to) return Response.json({ error: "not found" }, { status: 404 });
  return forwardJson(request, to);
}

export const GET = handle;
export const PUT = handle;
export const DELETE = handle;
