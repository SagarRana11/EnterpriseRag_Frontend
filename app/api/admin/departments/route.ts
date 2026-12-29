import { forwardJson } from "@/lib/access/proxy";

export const dynamic = "force-dynamic";

// FR-WEBACC-05: create a department (Super Admin; backend POST /admin/departments).
export function POST(request: Request): Promise<Response> {
  return forwardJson(request, "/admin/departments");
}
