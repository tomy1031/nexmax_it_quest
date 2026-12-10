/*
 * IT Quest の ライブラリの 見張り（scripts/sync_kuuki_yomi.mjs が 足す。ゲーム本体では ない）。
 * ゲームコーナーは ログインした 人だけ（docs/design/11_ネクストメイクライブラリ.md §9）。
 * アプリの 外で 開かれたら、アプリの ライブラリへ もどす。
 */
(function (root) {
  "use strict";
  var back = new URL("../../library", root.location.href).href;
  var parent = null;
  try {
    if (root.top !== root && root.parent.location.origin === root.location.origin) parent = root.parent;
  } catch (e) {
    parent = null;
  }
  function leave() {
    // 置きかわるまでの 間も ゲームを 見せない
    root.document.documentElement.style.visibility = "hidden";
    try {
      (parent ? root.top : root).location.replace(back);
    } catch (e) {
      root.location.replace(back);
    }
  }
  if (root.top === root) {
    leave();
    return;
  }
  if (!parent) {
    root.document.documentElement.innerHTML = "";
    root.stop && root.stop();
    return;
  }
  var open = false;
  root.addEventListener("message", function (e) {
    if (e.source !== parent || e.origin !== root.location.origin) return;
    if (e.data && e.data.type === "nexmax:gate-open") open = true;
  });
  var tries = 0;
  (function ask() {
    if (open) return;
    if (tries * 250 >= 1500) {
      leave();
      return;
    }
    tries += 1;
    parent.postMessage({ type: "nexmax:gate-ask" }, root.location.origin);
    root.setTimeout(ask, 250);
  })();
})(window);
