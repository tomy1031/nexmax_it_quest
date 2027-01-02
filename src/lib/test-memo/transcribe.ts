import { termsOf } from "@/lib/ai/live-hear";
import { openLister } from "@/lib/ai/live-list";
import { memoShots, type Memo } from "@/lib/test-memo/memo";
import { collect, closeTape } from "@/lib/test-memo/points";

/**
 * ネットの 無い 所で 録った 声を、あとで Gemini Live（使う 人の キー）に 聞かせて、1件ずつの メモに する。
 * 話しながらの とき（talk.ts）と 同じ 聞き方・同じ 一覧（docs/design/35_オフラインの確認.md §5）。
 */
export class TranscribeError extends Error {
  constructor(readonly reason: "noKey" | "key" | "network" | "audio") {
    super(reason);
  }
}

const RATE = 16_000;
/** 1回分（0.1秒）。話す 速さで 送る（速く 送ると 文字が ぬける ことが ある）。 */
const CHUNK = RATE / 10;
/** 1回の つなぎで 聞く 長さ。 */
const PIECE = RATE * 60 * 8;

/** どの 端末の 録音でも、Live が 読める 形（16kHz・16bit）に する。 */
export async function toPcm(voice: Blob): Promise<Int16Array> {
  try {
    // 読む ときに、この 速さに そろえて くれる
    const ctx = new OfflineAudioContext(1, 1, RATE);
    const sound = (await ctx.decodeAudioData(await voice.arrayBuffer())).getChannelData(0);
    return Int16Array.from(sound, (x) => Math.max(-1, Math.min(1, x)) * 0x7fff);
  } catch {
    throw new TranscribeError("audio");
  }
}

export async function hearVoice(
  apiKey: string,
  memo: Memo,
  voice: Blob,
  alive: () => boolean,
): Promise<void> {
  const key = apiKey.trim();
  if (!key) throw new TranscribeError("noKey");
  const pcm = await toPcm(voice);
  const shots = await memoShots(memo);
  const got = collect(memo.id);
  // 前に とちゅうまで 聞いて いたら、その つづきから
  let from = Math.round(((memo.heardTo ?? 0) / 1000) * RATE);
  while (from < pcm.length) {
    const piece = pcm.subarray(from, from + PIECE);
    got.base = (from / RATE) * 1000;
    const ear = openLister(key, got.events, termsOf(memo.screen));
    const views = [...(memo.spots ?? [])].filter((x) => shots[x.shot]);
    let seen = -1;
    const look = (ms: number) => {
      const at = Math.max(0, views.filter((x) => x.ms <= ms).length - 1);
      if (at === seen || !views[at]) return;
      seen = at;
      ear.see(shots[views[at].shot]!);
    };
    look(got.base);
    let fine = await ear.ready;
    const since = Date.now();
    for (let at = 0; fine && at < piece.length; at += CHUNK) {
      if (ear.dead() || !alive()) fine = false;
      else {
        look(got.base + (at / RATE) * 1000);
        ear.push(piece.slice(at, at + CHUNK));
        const ahead = ((at + CHUNK) / RATE) * 1000 - (Date.now() - since);
        if (ahead > 0) await new Promise((ok) => window.setTimeout(ok, ahead));
      }
    }
    if (fine) fine = await ear.finish();
    else ear.close();
    if (!fine) {
      await closeTape(memo.id, got, { whole: false });
      throw new TranscribeError(ear.why());
    }
    from += PIECE;
  }
  await closeTape(memo.id, got, {
    whole: true,
    ms: memo.ms || (pcm.length / RATE) * 1000,
    // つけっぱなしで 聞いて いた 物の 残り
    quiet: Boolean(memo.auto && memo.heardTo !== undefined),
  });
}
