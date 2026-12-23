import { playActions, usePlay } from "@/stages/play-store";

/**
 * 文の 中の ことばを 押した ときの 処理（1か所だけ。docs/design/04_ことばと読む補助.md §16）。
 *
 * ことばの span は 何百も 出るので、1つずつに 処理を 付けず、画面の いちばん 外側（window の capture）で 受ける。
 * いちばん 先に 受けるので、下の 画面（押すと 進む セリフの 枠・スペースで 話す マイク など）には 届かない。
 */

/** 押せる 物。この 中の ことばは 押せる 形に しない（押せる 物の 中に 押せる 物を 入れない）。 */
const PRESSABLE = [
  "button",
  "a",
  "label",
  "summary",
  "select",
  "input",
  "textarea",
  "[contenteditable='true']",
  ...[
    "button",
    "link",
    "option",
    "tab",
    "radio",
    "checkbox",
    "switch",
    "menuitem",
    "slider",
    "img",
  ].map((r) => `[role='${r}']`),
  // 押すと 選ぶ 表の 行 など（役目を 付けると 表が くずれる 物。data-pressable を 付ける）
  "[data-pressable]",
  // 飾り・読み上げない 写しの 中の 文
  "[aria-hidden='true']",
].join(",");

const WORD = "[data-testid='gloss-word']";
const CARD = "[data-testid='word-card']";

/** 字を 打つ 欄の 種類（この 欄の 見出しの 文は 問いの 文なので、押せるように する）。 */
const TYPED = /^(text|search|email|tel|url|password|number|date|time)$/;

/** el を 囲む 押せる 物。字を 打つ 欄の 見出し（label）は 数えない。 */
function pressableAround(el: Element): Element | null {
  let at = el.parentElement?.closest(PRESSABLE) ?? null;
  while (at instanceof HTMLLabelElement) {
    const c = at.control;
    const typed =
      c instanceof HTMLTextAreaElement || (c instanceof HTMLInputElement && TYPED.test(c.type));
    if (!typed) return at;
    at = at.parentElement?.closest(PRESSABLE) ?? null;
  }
  return at;
}

/**
 * ことばの span が 画面に 出た とき、押せる 物の 外なら 押せる 形（点線・Tab・役目）に する。
 * どこに 置かれたかは 出て みないと 分からないので、React の 文脈では なく DOM を 見る。
 */
export function armGlossWord(el: HTMLSpanElement | null): void {
  if (!el || pressableAround(el)) return;
  el.classList.add("gloss-word");
  el.setAttribute("role", "button");
  el.tabIndex = 0;
  el.dataset.testid = "gloss-word";
  el.dataset.word = el.dataset.gloss;
}

function wordOf(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const word = target.closest<HTMLElement>(WORD);
  // 出た あとで まわりが 押せる 物に かわった ときは、まわりの 動きに まかせる
  return word && !pressableAround(word) ? (word.dataset.word ?? null) : null;
}

function stop(e: Event): void {
  e.preventDefault();
  e.stopImmediatePropagation();
}

/** Tab で カードの 外（下の 画面）へ 出ない ように、カードの 中で 回す。 */
function keepTabInCard(e: KeyboardEvent): void {
  const card = document.querySelector<HTMLElement>(CARD);
  if (!card) return;
  const stops = Array.from(card.querySelectorAll<HTMLElement>("button, [tabindex='0']")).filter(
    (x) => x.offsetParent !== null,
  );
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return;
  const at = document.activeElement;
  const inside = at instanceof HTMLElement && card.contains(at) && at !== card;
  if (!inside || (e.shiftKey ? at === first : at === last)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}

let installed = false;
export function installGlossEvents(): void {
  if (installed) return;
  installed = true;

  window.addEventListener(
    "click",
    (e) => {
      const id = wordOf(e.target);
      if (!id) return;
      stop(e);
      playActions.openWord(id);
    },
    true,
  );

  /** カードが 開いて いる 間に 押しはじめた キー（はなした ことも 下の 画面に 知らせない）。 */
  const held = new Set<string>();
  window.addEventListener(
    "keydown",
    (e) => {
      const id = e.key === "Enter" || e.key === " " ? wordOf(e.target) : null;
      const open = usePlay.getState().wordCard;
      if (!id && !open) return;
      held.add(e.code);
      if (id) {
        stop(e);
        if (!e.repeat) playActions.openWord(id);
        return;
      }
      // カードの 中の ボタンを 押す・字を 送るなど、ブラウザの もとの 動きは 止めない
      if (e.key === "Escape") playActions.closeWord();
      else if (e.key === "Tab") keepTabInCard(e);
      e.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener(
    "keyup",
    (e) => {
      if (held.delete(e.code)) e.stopImmediatePropagation();
    },
    true,
  );
}
