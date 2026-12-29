import { forward } from "@/lib/drive/proxy";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Drive ids are URL-safe base64-like (mirrors the backend allowlist).
const DRIVE_ID = /^[A-Za-z0-9_-]{1,200}$/;

// Allowlist of backend connector paths per method (FR-WEBDRIVE-01).
function target(method: string, parts: string[], search: URLSearchParams): string | null {
  const [head, id, ...rest] = parts;
  if (rest.length) return null;
  const base = "/connectors/gdrive";
  if (head === undefined) return method === "GET" || method === "DELETE" ? base : null;
  if (id === undefined) {
    if (head === "auth-url" && method === "GET") return `${base}/auth-url`;
    if (head === "folders" && (method === "GET" || method === "POST")) return `${base}/folders`;
    if (head === "sync" && method === "POST") return `${base}/sync`;
    if (head === "imports" && method === "GET") return `${base}/imports`;
    if (head === "import" && method === "POST") return `${base}/import`;
    if (head === "browse" && method === "GET") {
      // D-0060 picker: only a valid folder id is passed through.
      const folder = search.get("folder_id") ?? "root";
      return DRIVE_ID.test(folder) ? `${base}/browse?folder_id=${folder}` : null;
    }
    return null;
  }
  if (head === "folders" && method === "DELETE" && UUID.test(id)) return `${base}/folders/${id}`;
  return null;
}

type Ctx = { params: Promise<{ path?: string[] }> };

async function handle(request: Request, ctx: Ctx): Promise<Response> {
  const { path = [] } = await ctx.params;
  const to = target(request.method, path, new URL(request.url).searchParams);
  if (!to) return Response.json({ error: "not found" }, { status: 404 });
  return forward(request, to);
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
