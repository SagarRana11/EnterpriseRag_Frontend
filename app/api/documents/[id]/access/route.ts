import { forwardJson, UUID } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

// FR-WEBACC-07: move a document between departments or reclassify it (backend FR-ACC-15).
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: "not found" }, { status: 404 });
  return forwardJson(request, `/documents/${id}/access`);
}
