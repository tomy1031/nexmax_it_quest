// 授業の見本はステージの中でだけ開く。直接開ける公開 HTML には置かない。
const testerSites = import.meta.glob<string>("./tester-sites/*/app.html", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** テスト画面の HTML（iframe の srcDoc に 渡す）。fixed は バグを 直した あとの 画面。 */
export function testerSiteHtml(site: string, fixed = false): string | undefined {
  const raw = testerSites[`./tester-sites/${site.replace(/^tools\/bug_report\//, "")}`];
  if (!raw) return undefined;
  const baseHref = new URL(import.meta.env.BASE_URL, window.location.origin).href;
  const html = raw.replace("<head>", `<head><base href="${baseHref}">`);
  return fixed ? html.replace("<html ", '<html data-fixed="1" ') : html;
}
