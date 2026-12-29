import { forwardJson, UUID } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

// FR-WEBFB-01: rate one of the caller's own answers (backend FR-EVL-18).
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; messageId: string }> },
): Promise<Response> {
  const { id, messageId } = await params;
  if (!UUID.test(id) || !UUID.test(messageId)) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  return forwardJson(request, `/conversations/${id}/messages/${messageId}/feedback`);
}
