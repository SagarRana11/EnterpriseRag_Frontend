// FR-WEBDRIVE-05: accept a bare folder id or a Drive folder URL.
const ID = /^[A-Za-z0-9_-]{1,200}$/;

export function folderId(input: string): string | null {
  const value = input.trim();
  const fromUrl = /\/folders\/([A-Za-z0-9_-]+)/.exec(value);
  if (fromUrl) return fromUrl[1];
  const fromQuery = /^https:\/\/drive\.google\.com\/.*[?&]id=([A-Za-z0-9_-]+)/.exec(value);
  if (fromQuery) return fromQuery[1];
  return ID.test(value) ? value : null;
}
