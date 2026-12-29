// D-0048: the refresh token lives only in this httpOnly cookie, scoped to the auth proxy routes.
export const REFRESH_COOKIE = "rag_refresh";
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // refresh token lifetime, FR-AUTH-03

function base(): string {
  const secure = process.env.NODE_ENV === "development" ? "" : "; Secure";
  return `Path=/api/auth; HttpOnly; SameSite=Strict${secure}`;
}

export function setRefreshCookie(token: string): string {
  return `${REFRESH_COOKIE}=${encodeURIComponent(token)}; ${base()}; Max-Age=${MAX_AGE_SECONDS}`;
}

export function clearRefreshCookie(): string {
  return `${REFRESH_COOKIE}=; ${base()}; Max-Age=0`;
}

export function readRefreshCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === REFRESH_COOKIE) {
      const value = decodeURIComponent(rest.join("="));
      return value || null;
    }
  }
  return null;
}
