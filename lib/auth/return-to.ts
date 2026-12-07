// FR-WEBAUTH-08: only same-origin paths, so returnTo cannot become an open redirect. Resolve
// with the URL parser itself: browsers strip tab/CR/LF, so "/\t/evil.example" would otherwise
// pass a string check yet navigate to evil.example.
const BASE = "http://same.origin";

export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || /[\u0000-\u001F\u007F\s\\]/.test(value)) return "/";
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return "/";
  }
  if (url.origin !== BASE || url.pathname.startsWith("/login")) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
