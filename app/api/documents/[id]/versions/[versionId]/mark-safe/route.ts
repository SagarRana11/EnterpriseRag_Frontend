import { forwardJson, UUID } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

// FR-WEBRRV-03: a manager clears the warning of a suspicious version (backend FR-RRV-01).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; versionId: string }> },
): Promise<Response> {
  const { id, versionId } = await params;
  if (!UUID.test(id) || !UUID.test(versionId)) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  return forwardJson(request, `/documents/${id}/versions/${versionId}/mark-safe`);
}
