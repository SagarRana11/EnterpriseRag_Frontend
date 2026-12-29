import { forward } from "@/lib/drive/proxy";
import { forwardUpload } from "@/lib/upload/proxy";

export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return forward(request, "/documents");
}

export function POST(request: Request): Promise<Response> {
  return forwardUpload(request);
}
