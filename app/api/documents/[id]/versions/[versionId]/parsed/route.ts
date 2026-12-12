import { forward } from "@/lib/drive/proxy";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ctx = { params: Promise<{ id: string; versionId: string }> };

// FR-WEBUPLOAD-07: the version's redacted parsed.json (backend FR-ING-18).
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { id, versionId } = await ctx.params;
  if (!UUID.test(id) || !UUID.test(versionId)) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  return forward(request, `/documents/${id}/versions/${versionId}/parsed`);
}
