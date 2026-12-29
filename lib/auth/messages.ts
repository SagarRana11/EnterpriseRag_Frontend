// BR-WEBAUTH-01: one message for every credential failure, so the UI never reveals whether an
// email exists or is locked. Raw backend bodies are never shown (spec 004, error handling).
export async function errorMessage(resp: Response): Promise<string> {
  if (resp.status === 401 || resp.status === 422) return "Invalid email or password.";
  if (resp.status === 429) {
    const wait = Number(resp.headers.get("retry-after"));
    return Number.isFinite(wait) && wait > 0
      ? `Too many attempts. Try again in ${wait} s.`
      : "Too many attempts. Try again shortly.";
  }
  return "Service unavailable. Try again later.";
}
