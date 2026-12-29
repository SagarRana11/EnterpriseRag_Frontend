import { backendFetch, relay } from "@/lib/auth/backend";

// 50 MB at ~1 Mbps takes about 7 min; far beyond the 5 s default.
const UPLOAD_TIMEOUT_MS = 600_000;

// FR-WEBUPLOAD-01: stream the multipart body; forward only Authorization and the
// multipart content-type (its boundary must survive). 401 without a token.
export async function forwardUpload(request: Request, path = "/documents"): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  const headers: Record<string, string> = { authorization };
  const contentType = request.headers.get("content-type");
  if (contentType) headers["content-type"] = contentType;
  const init: RequestInit & { duplex: "half" } = {
    method: "POST",
    headers,
    body: request.body,
    duplex: "half",
  };
  return relay(await backendFetch(path, init, UPLOAD_TIMEOUT_MS));
}
