import { BTN_ICONS, BtnIcon } from "@/ui/BtnIcon";
import { useState, type ReactNode } from "react";
import { IconClose, IconMemo, IconMenu } from "@/ui/icons";

/**
 * 画面の 部品の 一覧（/ui。先生と 作る 人の ための 画面。学生の 画面からは 行けない）。
 * 本物の クラスを そのまま 並べるので、src/styles/app.css を 直すと ここも 変わる。
 * 決まりと「前」の 形は docs/design/34_画面の部品の一覧.md。部品を 足したら、ここにも 1つ 足す。
 */
interface Part {
  name: string;
  use: string;
  code: string;
  show: ReactNode;
}

function Seg({ items, wide }: { items: string[]; wide?: boolean }) {
  const [on, setOn] = useState(items[0]);
  return (
    <div className={`seg ${wide ? "w-full" : ""}`} role="group">
      {items.map((x) => (
        <button key={x} type="button" aria-pressed={on === x} onClick={() => setOn(x)}>
          {x}
        </button>
      ))}
    </div>
  );
}

function Pick({ items, kind }: { items: string[]; kind: "opt" | "pick-card" }) {
  const [on, setOn] = useState(items[0]);
  return (
    <div className="flex flex-wrap gap-3">
      {items.map((x) => (
        <button
          key={x}
          type="button"
          className={`${kind} ${kind === "opt" ? "px-6!" : "items-center"}`}
          aria-pressed={on === x}
          onClick={() => setOn(x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}

const GROUPS: { title: string; lead: string; parts: Part[] }[] = [
  {
    title: "押す物",
    lead: "下に段がある。押すと、段の分だけしずむ。色は役目で決める。",
    parts: [
      {
        name: "いちばん大事な1つ",
        use: "はじめる・つぎへ・確かめる。1つの画面に1つ。",
        code: "btn btn-primary",
        show: (
          <button type="button" className="btn btn-primary px-8 text-xl">
            つぎへ
          </button>
        ),
      },
      {
        name: "優先度が低い",
        use: "もどる・もう一回・聞く・ヒント。",
        code: "btn btn-sub",
        show: (
          <button type="button" className="btn btn-sub">
            もう一回
          </button>
        ),
      },
      {
        name: "やめる・閉じる",
        use: "いいえ・やめる・とじる・話すのを止める。×はどの画面でもこの形。",
        code: "btn btn-coral ／ close-round",
        show: (
          <>
            <button type="button" className="btn btn-coral">
              やめる
            </button>
            <button type="button" className="close-round" aria-label="とじる">
              <IconClose className="h-5 w-5" />
            </button>
          </>
        ),
      },
      {
        name: "まだ押せない",
        use: "段がなくなって平らになる。字は読める。",
        code: "disabled",
        show: (
          <button type="button" className="btn btn-primary px-8 text-xl" disabled>
            つぎへ
          </button>
        ),
      },
      {
        name: "鳴っている間の「聞く」",
        use: "おしこまれた形。もう一度押すと止まる。",
        code: "btn btn-live",
        show: (
          <button type="button" className="btn btn-live">
            <BtnIcon name="stop" /> 止める
          </button>
        ),
      },
      {
        name: "物語の動きのアイコン",
        use: "主人公が物語の中でする動き（話す・聞く・たのむ）だけに付ける。色はボタンにそろう。",
        code: '<BtnIcon name="mic" />',
        show: (
          <div className="grid gap-2 text-white">
            {(["btn-primary", "btn-sub", "btn-coral"] as const).map((tone) => (
              <div
                key={tone}
                className={`btn ${tone} flex-wrap justify-start gap-x-1.5 gap-y-2 text-[1.05rem]`}
              >
                {BTN_ICONS.slice(0, tone === "btn-primary" ? undefined : 8).map((name) => (
                  <span key={name} title={name} className="flex">
                    <BtnIcon name={name} className="bi-only" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        ),
      },
      {
        name: "右上にならぶ物",
        use: "読み上げ・日報・メニュー。1つの台にのせる。",
        code: "dock ＋ dock-item",
        show: (
          <div className="dock">
            <button type="button" className="dock-item">
              0.75x
            </button>
            <button type="button" className="dock-item">
              <IconMemo className="h-5 w-5" /> 日報
            </button>
            <button type="button" className="dock-item">
              <IconMenu className="h-5 w-5" /> メニュー
            </button>
          </div>
        ),
      },
      {
        name: "台に1つだけの物",
        use: "画面の下の近道（単語セット・聞く練習）。",
        code: "dock-solo",
        show: (
          <button type="button" className="dock-solo">
            単語セット
          </button>
        ),
      },
    ],
  },
  {
    title: "選ぶ物",
    lead: "画面を切りかえる物は、選んだ側が緑。答えや物を選ぶ札は、金のふち（緑にすると「正解」に見えるため）。",
    parts: [
      {
        name: "切りかえ・タブ",
        use: "設定の あり／なし、PC／スマホの幅、ことばノート／文法ノート。",
        code: "seg",
        show: <Seg items={["あり", "なし"]} />,
      },
      {
        name: "選択肢",
        use: "問いの答え。",
        code: "opt",
        show: <Pick kind="opt" items={["電車が おくれる。", "駅に 人が 多い。"]} />,
      },
      {
        name: "選ぶ札",
        use: "一覧の1つ・しぼりこみ・カード。",
        code: "pick-card",
        show: <Pick kind="pick-card" items={["天守閣", "大手門", "桜門"]} />,
      },
    ],
  },
  {
    title: "見るだけの物",
    lead: "平ら。押せる物とまちがえない形にする。",
    parts: [
      {
        name: "進み具合・一言の案内",
        use: "少しすける。",
        code: "look-tag",
        show: <span className="look-tag">0 / 63 ステージ クリア</span>,
      },
      {
        name: "しるし・分類",
        use: "1つの画面に4色まで。",
        code: "tag ＋ tag-green・tag-teal・tag-amber・tag-coral",
        show: (
          <>
            <span className="tag">ミーティング</span>
            <span className="tag tag-green">例文</span>
            <span className="tag tag-teal">第1週</span>
            <span className="tag tag-amber">N3</span>
            <span className="tag tag-coral">必ず入れる</span>
          </>
        ),
      },
      {
        name: "話す人の名札",
        use: "色は人ごとに決まっている。",
        code: "name-tag",
        show: <span className="name-tag bg-[#c65a2b]">ヘンディさん</span>,
      },
    ],
  },
  {
    title: "入れもの（IT Quest らしさの芯）",
    lead: "会社の道具と紙。形も絵も変えない。上にのるボタンだけを、上の決まりにそろえる。",
    parts: [
      {
        name: "付箋",
        use: "やること・短いメモ。",
        code: "sticky-note",
        show: <div className="sticky-note w-56 px-4 pt-4 pb-3 font-extrabold">会社に 行く</div>,
      },
      {
        name: "手帳・メモ帳",
        use: "メモ・日報。メニューの手帳は menu-book.css。",
        code: "notebook",
        show: <div className="notebook w-56 px-4 pt-3 pb-2 font-extrabold">御堂筋線の ホーム</div>,
      },
      {
        name: "クリップボード",
        use: "書類・明細・お知らせ。",
        code: "clip-board",
        show: <div className="clip-board w-60 px-4 py-6 text-center font-extrabold">報告書</div>,
      },
      {
        name: "会社のノートパソコン",
        use: "メール・コード・システム。",
        code: "laptop ＋ work-head",
        show: (
          <div className="laptop w-64 overflow-hidden">
            <div className="work-head px-4 py-2 font-black text-white">メール</div>
            <div className="px-4 py-4 font-extrabold">本文</div>
          </div>
        ),
      },
      {
        name: "ふきだし",
        use: "セリフ。下にうすい段。",
        code: "bubble",
        show: (
          <div className="bubble w-64 px-8 py-5 text-lg font-extrabold">おはよう ございます！</div>
        ),
      },
      {
        name: "カード",
        use: "画面の上に出る紙。",
        code: "glass-rainbow",
        show: (
          <div className="glass-rainbow w-60 rounded-[var(--r-card)] px-5 py-5 font-extrabold">
            この 場面の ことば
          </div>
        ),
      },
    ],
  },
];

export default function UiListScreen() {
  let no = 0;
  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="ui-list">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-black">画面の部品の一覧</h1>
          <p className="text-lg font-bold">
            下に段がある物は押せる。平らな物は押せない。ここの部品は本物なので、押して確かめられます。
          </p>
        </header>
        {GROUPS.map((g) => (
          <section key={g.title} className="flex flex-col gap-3">
            <h2 className="text-2xl font-black">{g.title}</h2>
            <p className="text-base font-bold">{g.lead}</p>
            <ul className="grid gap-4 md:grid-cols-2">
              {g.parts.map((p) => {
                no += 1;
                return (
                  <li
                    key={p.code}
                    className="flex flex-col gap-3 rounded-[var(--r-card)] bg-[var(--paper)] p-5"
                  >
                    <div className="flex min-h-24 flex-wrap items-center justify-center gap-3 rounded-[var(--r-box)] bg-[#e4eef0] p-4">
                      {p.show}
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-black tabular-nums">{no}</span>
                      <h3 className="text-lg font-black">{p.name}</h3>
                    </div>
                    <p className="text-base font-bold">{p.use}</p>
                    <code className="text-sm">{p.code}</code>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
