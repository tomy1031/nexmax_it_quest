import { BASE_URL } from "@/lib/env";

/**
 * パソコンの Chrome・Edge で「アプリとして 入れる」を 出す ための しるしを、準備の 画面でだけ 付ける
 * （学生の 画面には 付けない。docs/design/35_オフラインの確認.md §2）。
 * iPad と iPhone には 付けない。ホーム画面の アプリは Safari と 保存する 所が 別で、
 * Safari で 準備した 物も ログインも 無い 所から 始まって しまう ため。
 */
export function linkManifest(): () => void {
  if ("standalone" in navigator) return () => undefined;
  const link = document.createElement("link");
  link.rel = "manifest";
  link.href = `${BASE_URL}manifest.webmanifest`;
  document.head.appendChild(link);
  return () => link.remove();
}
