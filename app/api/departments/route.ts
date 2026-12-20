import { forward } from "@/lib/drive/proxy";

export const dynamic = "force-dynamic";

// FR-WEBACC-01: departments the caller can see (backend GET /departments, spec 013).
export function GET(request: Request): Promise<Response> {
  return forward(request, "/departments");
}
