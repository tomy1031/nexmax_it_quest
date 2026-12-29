/** 歩く・カメラを 動かす 計算の 1歩の 長さ（秒）。これより 長い 時間は、この 長さに 分けて 進める。 */
export const STEP = 0.05;
/** 絵が どんなに おそくても、1枚で これより 先へは 進めない（秒）。 */
const LONGEST = 0.5;

/**
 * 絵 1枚で 進める 時間（秒）。raw は 前の 絵からの 時間、prev は その 1枚前の raw。
 * 1回だけの 引っかかり（場面を 読む ときなど）では STEP で とめて、急に とばない。
 * ずっと おそい PC では 本当の 時間で 進める（STEP で とめると、1秒に 10枚の PC では 歩く 速さが 半分に なる）。
 */
export function frameTime(raw: number, prev: number): number {
  return Math.min(raw, Math.max(STEP, Math.min(prev, LONGEST)));
}

/** 進める 時間を、STEP より 長く ない 歩に 分ける（かべの 当たり・曲がり角・近づいた 合図を とばさない）。 */
export function stepsOf(time: number): { count: number; dt: number } {
  const count = Math.max(1, Math.ceil(time / STEP - 1e-6));
  return { count, dt: time / count };
}
