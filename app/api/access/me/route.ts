import { forward } from "@/lib/drive/proxy";

export const dynamic = "force-dynamic";

// FR-WEBACC-03: caller's departments, roles and CASL rules (backend GET /access/me).
export function GET(request: Request): Promise<Response> {
  return forward(request, "/access/me");
}
