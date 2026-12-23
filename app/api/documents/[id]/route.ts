import { forward } from "@/lib/drive/proxy";

export const dynamic = "force-dynamic";

// Only UUID ids reach the backend, so the path cannot be steered elsewhere.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function handle(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id)) return Response.json({ error: "not found" }, { status: 404 });
  return forward(request, `/documents/${id}`);
}

export const GET = handle;
// FR-WEBUPLOAD-09: backend BR-ING-04 checks who may delete.
export const DELETE = handle;
