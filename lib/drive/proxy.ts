import { backendFetch, relay } from "@/lib/auth/backend";

// FR-WEBDRIVE-01: forward only Authorization and a JSON body; 401 without a token.
export async function forward(request: Request, path: string): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  const headers: Record<string, string> = { authorization };
  const init: RequestInit = { method: request.method, headers };
  if (request.method === "POST") {
    headers["content-type"] = "application/json";
    init.body = (await request.text()) || "{}";
  }
  // POST /folders and GET /browse call Drive live; allow longer than the 5 s default.
  const live = request.method === "POST" || path.includes("/browse");
  return relay(await backendFetch(path, init, live ? 15000 : undefined));
}
