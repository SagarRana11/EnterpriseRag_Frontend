import { forwardJson, UUID } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

// FR-WEBRISK-01: approve or reject a quarantined version (backend FR-ING-10).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; versionId: string }> },
): Promise<Response> {
  const { id, versionId } = await params;
  if (!UUID.test(id) || !UUID.test(versionId)) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  return forwardJson(request, `/documents/${id}/versions/${versionId}/quarantine-decision`);
}
