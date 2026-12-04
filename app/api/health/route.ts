// Same-origin proxy so the API needs no CORS (FR-FND-08). Only /health is forwarded, and
// API_URL is read per request so containers can set it at runtime (task 009).
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const apiUrl = process.env.API_URL ?? "http://localhost:8000";
  try {
    const upstream = await fetch(`${apiUrl}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return Response.json({ error: "backend unreachable" }, { status: 502 });
  }
}
