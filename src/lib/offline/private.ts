/**
 * Safari の プライベートの タブか。そこでは、入れた 物が 読み直した だけで 消える
 * （2027-01-02 に WebKit で 確かめた。ふつうの タブは、閉じて 開き直しても 残る）。
 * Safari は プライベートの ときだけ、ファイルの 置き場を この 言葉で ことわる。ほかの ブラウザは 分からないので false。
 */
export async function isPrivateTab(): Promise<boolean> {
  try {
    await navigator.storage?.getDirectory?.();
    return false;
  } catch (e) {
    return String((e as { message?: string } | null)?.message ?? e).includes(
      "unknown transient reason",
    );
  }
}
