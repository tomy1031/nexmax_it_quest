/** 未確認・学生・ゲストの セリフは、前と 同じく 自分で「聞く」を 押す。 */
export function teacherDialogueAudioEnabled(
  teacherId: string | null,
  choices: Readonly<Record<string, boolean>>,
): boolean {
  if (!teacherId) return false;
  // 初めから ON。端末に 保存した 明示的な ON/OFF が あれば そちらを 使う。
  return choices?.[teacherId] !== false;
}
