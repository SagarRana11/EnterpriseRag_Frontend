import { forwardJson } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

// FR-WEBACC-06: member picker search (backend spec 014 GET /users/lookup).
export function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return forwardJson(request, `/users/lookup?q=${encodeURIComponent(q)}`);
}
