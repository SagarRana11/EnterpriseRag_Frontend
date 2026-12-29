import { backendFetch } from "@/lib/auth/backend";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ctx = { params: Promise<{ id: string; versionId: string }> };

// Streams the stored original file (binary) so the admin can open it.
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { id, versionId } = await ctx.params;
  if (!UUID.test(id) || !UUID.test(versionId)) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  const upstream = await backendFetch(
    `/documents/${id}/versions/${versionId}/original`,
    { headers: { authorization } },
    30000,
  );
  const headers = new Headers({ "x-content-type-options": "nosniff", "cache-control": "no-store" });
  for (const name of ["content-type", "content-length", "content-disposition"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
