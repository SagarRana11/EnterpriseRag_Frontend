import { adminUsersTarget, forwardJson } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

// FR-WEBCON-01: user administration (backend FR-AUTH-08); the backend requires a Super Admin.
async function handle(
  request: Request,
  { params }: { params: Promise<{ path?: string[] }> },
): Promise<Response> {
  const target = adminUsersTarget(request.method, (await params).path ?? []);
  if (!target) return Response.json({ error: "not found" }, { status: 404 });
  return forwardJson(request, target);
}

export { handle as GET, handle as PATCH, handle as POST };
