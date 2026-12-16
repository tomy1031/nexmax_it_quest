/**
 * OAuth は、すでに 許可されて いる 設定の URL に 戻る。
 * ふつうに 設定を 開いた ときは、タイトルへ 戻さない。
 */
export function isLoginReturn(
  location: Pick<Location, "pathname" | "search" | "hash">,
  base: string,
): boolean {
  if (location.pathname !== `${base}/settings`) return false;
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  return (
    query.has("code") ||
    query.has("error") ||
    query.has("error_code") ||
    hash.has("error") ||
    hash.has("error_code")
  );
}
