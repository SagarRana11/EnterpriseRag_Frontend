import { backendFetch, jsonInit, relay } from "@/lib/auth/backend";

export const dynamic = "force-dynamic";

// FR-WEBSEARCH-01: only Authorization and the JSON body go to the backend. 10 s because the
// search calls the embedding model and Cohere (RAG_PROJ spec 005).
export async function POST(request: Request): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  const init = jsonInit(undefined, authorization);
  init.body = (await request.text()) || "{}";
  return relay(await backendFetch("/retrieval/search", init, 10000));
}
