import { createConversation } from "@/lib/agent/proxy";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return createConversation(request);
}
