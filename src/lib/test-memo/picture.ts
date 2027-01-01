import { addAfterEffect, invalidate } from "@react-three/fiber";

/**
 * いまの 画面を 1枚の 絵に する（docs/design/35_オフラインの確認.md §4）。
 * 画面の 共有（getDisplayMedia）は iPad と iPhone に 無いので、使わない。
 *
 * やり方: 画面の HTML の 写しを、スタイル・絵・字の 形と いっしょに SVG（foreignObject）に 入れて 描く。
 * 3D と ビデオは、その ときの 1こまを 絵に して 写しに 入れる。
 * HTML が 描けない 端末では、3D の 1こまだけを 残す（画面の 場所と 文は いつも 記録に 残る）。
 */
export interface Picture {
  blob: Blob | null;
  kind: "full" | "3d" | "none";
}

const LONG_SIDE = 1600;
const WAIT_MS = 15_000;
const XHTML = "http://www.w3.org/1999/xhtml";
const SVG = "http://www.w3.org/2000/svg";
/** 写しに 入れない 物（メモの ボタン・プログラム）。 */
const SKIP = new Set(["SCRIPT", "NOSCRIPT", "LINK", "STYLE", "TEMPLATE"]);

type Swap = { at: HTMLElement; src: Promise<string | null> };

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const frame = () =>
  new Promise<void>((r) => {
    const t = window.setTimeout(r, 200);
    requestAnimationFrame(() => {
      window.clearTimeout(t);
      r();
    });
  });

// ── 3D の 1こま ──

/** 3D は 描いた すぐ あとでないと 読めない（中身が 消える）ので、描き終わった 所で 写す。 */
function grabCanvases(list: HTMLCanvasElement[]): Promise<Map<HTMLCanvasElement, string>> {
  return new Promise((resolve) => {
    const out = new Map<HTMLCanvasElement, string>();
    let off: () => void = () => undefined;
    let done = false;
    const grab = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      off();
      for (const c of list) {
        const url = canvasUrl(c);
        if (url) out.set(c, url);
      }
      resolve(out);
    };
    const timer = window.setTimeout(grab, list.length ? 700 : 0);
    if (!list.length) return;
    off = addAfterEffect(grab);
    invalidate();
  });
}

function canvasUrl(c: HTMLCanvasElement | HTMLVideoElement): string | null {
  const w = c instanceof HTMLCanvasElement ? c.width : c.videoWidth;
  const h = c instanceof HTMLCanvasElement ? c.height : c.videoHeight;
  if (!w || !h) return null;
  const s = Math.min(1, LONG_SIDE / Math.max(w, h));
  const copy = document.createElement("canvas");
  copy.width = Math.max(1, Math.round(w * s));
  copy.height = Math.max(1, Math.round(h * s));
  try {
    copy.getContext("2d")?.drawImage(c, 0, 0, copy.width, copy.height);
    // 透きとおる 所が ある 小さい 絵は PNG（JPEG では 黒く なる）
    return w * h > 400_000 ? copy.toDataURL("image/jpeg", 0.85) : copy.toDataURL("image/png");
  } catch {
    return null;
  }
}

// ── 絵・字の 形を 中に 入れる ──

const urls = new Map<string, Promise<string | null>>();
function dataUrl(src: string): Promise<string | null> {
  if (src.startsWith("data:")) return Promise.resolve(src);
  let p = urls.get(src);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(src);
        if (!res.ok) return null;
        const blob = await res.blob();
        return await new Promise<string>((ok, ng) => {
          const r = new FileReader();
          r.onload = () => ok(String(r.result));
          r.onerror = () => ng(r.error);
          r.readAsDataURL(blob);
        });
      } catch {
        return null;
      }
    })();
    urls.set(src, p);
    void p.then((v) => {
      if (!v) urls.delete(src);
    });
    // 覚えすぎない（古い 物から 消す）
    if (urls.size > 160) urls.delete(urls.keys().next().value!);
  }
  return p;
}

const URL_IN = /url\((["']?)(.*?)\1\)/g;
async function inlineUrls(value: string, base: string): Promise<string> {
  const found = [...value.matchAll(URL_IN)].map((m) => m[2]!);
  let out = value;
  for (const u of found) {
    if (u.startsWith("#") || u.startsWith("data:")) continue;
    const v = await dataUrl(new URL(u, base).href);
    out = out.replaceAll(u, v ?? "data:,");
  }
  return out;
}

/** 「U+3042-3050, U+4E??」の 中に、使った 字が あるか。 */
export function rangeHas(range: string, chars: ReadonlySet<number>): boolean {
  if (!range) return true;
  for (const part of range.split(",")) {
    const m = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(part.trim());
    if (!m) continue;
    const from = parseInt(m[1]!.replaceAll("?", "0"), 16);
    const to = m[2] ? parseInt(m[2], 16) : parseInt(m[1]!.replaceAll("?", "f"), 16);
    if (to - from < 64) {
      for (let c = from; c <= to; c += 1) if (chars.has(c)) return true;
    } else {
      for (const c of chars) if (c >= from && c <= to) return true;
    }
  }
  return false;
}

const PAINTED = [
  "background-image",
  "mask-image",
  "-webkit-mask-image",
  "border-image-source",
  "list-style-image",
] as const;
const MARK = "data-shot";

interface CssSet {
  text: string;
  fonts: { family: string; css: string; range: string; weight: string; base: string }[];
  count: number;
}
const cssOf = new WeakMap<Document, CssSet>();

/** 画面の スタイルを 1つの 文に する（字の 形は 別に する）。 */
function readCss(doc: Document): CssSet {
  const kept = cssOf.get(doc);
  const rules = (s: CSSStyleSheet) => {
    try {
      return s.cssRules;
    } catch {
      return null;
    }
  };
  const count = [...doc.styleSheets].reduce((n, s) => n + (rules(s)?.length ?? 0), 0);
  if (kept?.count === count) return kept;
  const out: CssSet = { text: "", fonts: [], count };
  const parts: string[] = [];
  for (const sheet of doc.styleSheets) {
    for (const rule of rules(sheet) ?? []) {
      if (rule instanceof (doc.defaultView ?? window).CSSFontFaceRule) {
        const st = rule.style;
        out.fonts.push({
          family: st.getPropertyValue("font-family").replaceAll(/["']/g, "").trim(),
          range: st.getPropertyValue("unicode-range"),
          weight: st.getPropertyValue("font-weight") || "400",
          css: rule.cssText,
          base: sheet.href ?? doc.baseURI,
        });
      } else parts.push(rule.cssText);
    }
  }
  out.text = parts.join("\n");
  cssOf.set(doc, out);
  return out;
}

// ── 写しを 作る ──

interface Shot {
  html: HTMLElement;
  swaps: Swap[];
  /** 写しの 要素に 足す スタイル（絵の URL を 中に 入れた 物）。 */
  styles: Promise<string>[];
  chars: Set<number>;
  families: Set<string>;
  weights: Set<string>;
}

/** 画面の 写しを 作る。ここは 待たずに 終わる（押した ときの 画面に する ため）。 */
function copyPage(doc: Document, grabbed: Promise<Map<HTMLCanvasElement, string>>): Shot {
  const win = doc.defaultView ?? window;
  const shot: Shot = {
    html: doc.createElementNS(XHTML, "html") as HTMLElement,
    swaps: [],
    styles: [],
    chars: new Set(),
    families: new Set(),
    weights: new Set(),
  };
  let n = 0;
  const swap = (from: Element, src: Promise<string | null>): HTMLElement => {
    const img = doc.createElementNS(XHTML, "img") as HTMLElement;
    const r = from.getBoundingClientRect();
    for (const a of ["class", "style"])
      if (from.hasAttribute(a)) img.setAttribute(a, from.getAttribute(a)!);
    const cs = win.getComputedStyle(from);
    img.style.width = `${(from as HTMLElement).offsetWidth || r.width}px`;
    img.style.height = `${(from as HTMLElement).offsetHeight || r.height}px`;
    img.style.display = cs.display === "inline" ? "inline-block" : cs.display;
    img.style.objectFit = cs.objectFit;
    shot.swaps.push({ at: img, src });
    return img;
  };
  const visit = (from: Element): Node | null => {
    if (SKIP.has(from.tagName) || from.hasAttribute("data-test-memo")) return null;
    const cs = win.getComputedStyle(from);
    if (cs.display === "none") return null;
    if (from instanceof win.HTMLCanvasElement)
      return swap(
        from,
        grabbed.then((m) => m.get(from) ?? canvasUrl(from)),
      );
    if (from instanceof win.HTMLVideoElement) return swap(from, Promise.resolve(canvasUrl(from)));
    if (from instanceof win.HTMLIFrameElement) {
      let inner: Document | null = null;
      try {
        inner = from.contentDocument;
      } catch {
        /* ほかの サイトの 中は 読めない */
      }
      return swap(
        from,
        inner?.body
          ? renderDoc(inner).then((c) => c?.toDataURL("image/jpeg", 0.85) ?? null)
          : Promise.resolve(null),
      );
    }
    const to = from.cloneNode(false) as HTMLElement;
    if (from instanceof win.HTMLImageElement) {
      to.removeAttribute("srcset");
      to.removeAttribute("loading");
      const src = from.currentSrc || from.src;
      to.removeAttribute("src");
      if (src) shot.swaps.push({ at: to, src: dataUrl(src) });
      return to;
    }
    if (from instanceof win.HTMLInputElement) {
      if (from.type === "password") to.setAttribute("value", "*".repeat(from.value.length));
      else to.setAttribute("value", from.value);
      if (from.checked) to.setAttribute("checked", "");
      else to.removeAttribute("checked");
      for (const ch of from.value || from.placeholder) shot.chars.add(ch.codePointAt(0)!);
    }
    if (from instanceof win.HTMLTextAreaElement) {
      to.textContent = from.value;
      for (const ch of from.value || from.placeholder) shot.chars.add(ch.codePointAt(0)!);
      return to;
    }
    shot.families.add(cs.fontFamily);
    shot.weights.add(cs.fontWeight);
    // 絵の URL は SVG の 中からは 読めないので、中身を 入れた スタイルを 足す
    for (const pseudo of ["", "::before", "::after"]) {
      const style = pseudo ? win.getComputedStyle(from, pseudo) : cs;
      if (pseudo) {
        const text = style.content;
        if (!text || text === "none" || text === "normal") continue;
        for (const ch of text) shot.chars.add(ch.codePointAt(0)!);
      }
      for (const prop of PAINTED) {
        const v = style.getPropertyValue(prop);
        if (!v.includes("url(")) continue;
        let id = to.getAttribute?.(MARK);
        if (!id) {
          id = String((n += 1));
          to.setAttribute(MARK, id);
        }
        const at = `[${MARK}="${id}"]${pseudo}`;
        shot.styles.push(
          inlineUrls(v, doc.baseURI).then((css) => `${at}{${prop}:${css} !important}`),
        );
      }
    }
    const top = from.scrollTop;
    const left = from.scrollLeft;
    for (const child of from.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.nodeValue ?? "";
        for (const ch of text) shot.chars.add(ch.codePointAt(0)!);
        to.appendChild(doc.createTextNode(text));
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const c = visit(child as Element);
        if (c) to.appendChild(c);
      }
    }
    if (from instanceof win.HTMLSelectElement)
      [...to.children].forEach((o, i) =>
        i === from.selectedIndex ? o.setAttribute("selected", "") : o.removeAttribute("selected"),
      );
    // スクロールした 分だけ、中身を ずらす
    if ((top || left) && to.firstElementChild && from !== doc.scrollingElement) {
      const first = to.firstElementChild as HTMLElement;
      const was = win.getComputedStyle(from.firstElementChild!);
      if (top) first.style.marginTop = `${parseFloat(was.marginTop) - top}px`;
      if (left) first.style.marginLeft = `${parseFloat(was.marginLeft) - left}px`;
      to.style.overflow = "hidden";
    }
    return to;
  };
  const root = doc.documentElement;
  for (const a of root.attributes) shot.html.setAttribute(a.name, a.value);
  const body = visit(doc.body);
  if (body) shot.html.appendChild(body);
  return shot;
}

async function fontsCss(css: CssSet, shot: Shot): Promise<string> {
  const used = [...shot.families].join(",");
  const weights = [...shot.weights].map(Number).filter(Boolean);
  // その 太さの 形が 無い ときは、近い 太さの 形で 描かれる。使った 太さに いちばん 近い 物を 入れる
  const near = (family: string) => {
    const has = [...new Set(css.fonts.filter((f) => f.family === family).map((f) => f.weight))];
    return new Set(
      weights.map(
        (w) => has.toSorted((a, b) => Math.abs(parseInt(a) - w) - Math.abs(parseInt(b) - w))[0],
      ),
    );
  };
  const nearOf = new Map<string, Set<string | undefined>>();
  const picked = css.fonts.filter((f) => {
    if (!used.includes(f.family)) return false;
    if (!nearOf.has(f.family)) nearOf.set(f.family, near(f.family));
    return nearOf.get(f.family)!.has(f.weight) && rangeHas(f.range, shot.chars);
  });
  return (await Promise.all(picked.map((f) => inlineUrls(f.css, f.base)))).join("\n");
}

const isSafari = () =>
  /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent);

/** ページを 1枚に 描く（描けなければ null）。 */
async function renderDoc(
  doc: Document,
  grabbed?: Promise<Map<HTMLCanvasElement, string>>,
): Promise<HTMLCanvasElement | null> {
  const win = doc.defaultView ?? window;
  const w = win.innerWidth;
  const h = win.innerHeight;
  if (!w || !h) return null;
  const css = readCss(doc);
  const shot = copyPage(doc, grabbed ?? grabCanvases([...doc.querySelectorAll("canvas")]));
  const [fonts, styles] = await Promise.all([fontsCss(css, shot), Promise.all(shot.styles)]);
  await Promise.all(
    shot.swaps.map(async ({ at, src }) => {
      const v = await src;
      if (v) at.setAttribute("src", v);
      else at.style.visibility = "hidden";
    }),
  );
  const style = document.createElementNS(XHTML, "style");
  style.textContent = [
    fonts,
    css.text,
    ...styles,
    // 動きは 始めの 形に もどって しまうので 止める
    "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}",
  ].join("\n");
  shot.html.insertBefore(style, shot.html.firstChild);

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const rootStyle = doc.documentElement.getAttribute("style") ?? "";
  const size = win.getComputedStyle(doc.documentElement).fontSize;
  svg.setAttribute("style", `${rootStyle};font-size:${size}`);
  const inner = document.createElementNS(SVG, "foreignObject");
  inner.setAttribute("width", "100%");
  inner.setAttribute("height", "100%");
  shot.html.style.width = `${w}px`;
  shot.html.style.height = `${h}px`;
  shot.html.style.overflow = "hidden";
  inner.appendChild(shot.html);
  svg.appendChild(inner);
  // XML に 入れられない 字を 取る
  const xml = new XMLSerializer()
    .serializeToString(svg)
    // eslint-disable-next-line no-control-regex
    .replaceAll(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");

  const img = new Image();
  img.decoding = "sync";
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  await new Promise<void>((ok, ng) => {
    img.onload = () => ok();
    img.onerror = () => ng(new Error("svg"));
  });
  await img.decode().catch(() => undefined);
  const scale = Math.min(win.devicePixelRatio || 1, LONG_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const g = canvas.getContext("2d");
  if (!g) return null;
  // Safari は、中の 絵と 字の 形が はじめの 1回では 出ない ことが ある。少し 待って 描きなおす
  const turns = isSafari() ? 4 : 1;
  for (let i = 0; i < turns; i += 1) {
    if (i) await wait(160);
    await frame();
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob | null>((r) => c.toBlob((b) => r(b), "image/jpeg", 0.82));

/** いまの 画面の 絵。だめな ときも 例外を 投げない。 */
export async function takePicture(): Promise<Picture> {
  const canvases = [...document.querySelectorAll("canvas")];
  const grabbed = grabCanvases(canvases);
  try {
    const canvas = await Promise.race([
      renderDoc(document, grabbed),
      wait(WAIT_MS).then(() => null),
    ]);
    const blob = canvas && (await toBlob(canvas));
    if (blob) return { blob, kind: "full" };
  } catch (e) {
    console.warn("picture", e);
  }
  try {
    // いちばん 大きい 3D だけ 残す
    const map = await grabbed;
    const big = canvases
      .filter((c) => map.has(c))
      .sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (big) return { blob: await (await fetch(map.get(big)!)).blob(), kind: "3d" };
  } catch {
    /* 絵が 無くても、場所と 文は 残る */
  }
  return { blob: null, kind: "none" };
}

/** 画面に 出て いる 文（ふりがなは 取る）。絵が だめな ときも、どの 画面かが 分かる。 */
export function screenText(max = 1500): string {
  const out: string[] = [];
  const visit = (el: Element) => {
    if (SKIP.has(el.tagName) || el.hasAttribute("data-test-memo")) return;
    if (el.tagName === "RT" || el.tagName === "RP" || el.getAttribute("aria-hidden") === "true")
      return;
    for (const c of el.childNodes) {
      if (c.nodeType === Node.TEXT_NODE) out.push(c.nodeValue ?? "");
      else if (c.nodeType === Node.ELEMENT_NODE) visit(c as Element);
    }
    if (!/^(SPAN|RUBY|RB|B|STRONG|EM|I)$/.test(el.tagName)) out.push("\n");
  };
  visit(document.body);
  return out
    .join("")
    .split("\n")
    .map((x) => x.replaceAll(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, max);
}
