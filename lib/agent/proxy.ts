import { backendFetch, jsonInit, relay } from "@/lib/auth/backend";

// An L2 turn can run ~30 s p95 (backend spec 009); the stream is cut only past this.
const STREAM_TIMEOUT_MS = 300_000;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// FR-WEBORCH-01: only Authorization and the JSON body go to the backend.
export async function createConversation(request: Request): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  const init = jsonInit(undefined, authorization);
  init.body = (await request.text()) || "{}";
  return relay(await backendFetch("/conversations", init));
}

// FR-WEBORCH-01: SSE is passed through unbuffered; errors before the stream are relayed as JSON.
export async function sendMessage(request: Request, id: string): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!UUID.test(id)) return Response.json({ error: "not found" }, { status: 404 });
  const init = jsonInit(undefined, authorization);
  init.body = (await request.text()) || "{}";
  const upstream = await backendFetch(`/conversations/${id}/messages`, init, STREAM_TIMEOUT_MS);
  const type = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !type.startsWith("text/event-stream") || !upstream.body) {
    return relay(upstream);
  }
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
