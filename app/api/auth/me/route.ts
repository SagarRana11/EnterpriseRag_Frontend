import { backendFetch, relay } from "@/lib/auth/backend";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return Response.json({ error: "unauthorized" }, { status: 401 });
  return relay(await backendFetch("/auth/me", { headers: { authorization } }));
}
