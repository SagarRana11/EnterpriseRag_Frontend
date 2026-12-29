import { adminDepartmentsTarget, forwardJson } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(request: Request, ctx: Ctx): Promise<Response> {
  const { path } = await ctx.params;
  const to = adminDepartmentsTarget(request.method, path);
  if (!to) return Response.json({ error: "not found" }, { status: 404 });
  return forwardJson(request, to);
}

export const PATCH = handle;
export const POST = handle;
