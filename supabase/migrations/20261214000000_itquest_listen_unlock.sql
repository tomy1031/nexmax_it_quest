-- 先生の パスワード（入社式の 社長の 話の 聞く 練習。docs/design/16_社長の話.md §4）。
-- 50％に 届かずに 止まって いる 学生の 絵の 問題を、先生が 口で 伝えた 言葉で 開ける。
--
-- itquest_settings は だれでも 読めるので、言葉 そのものは 置かない。
-- 学生の 端末と 同じ 計算（src/lib/unlock-word.ts: 決まった 頭 ＋ 言葉を SHA-256）の 16進 64字だけを 置く。
-- 空（''）は「まだ 決めて いない」（パスワードでは 開かない）。
-- 読む・書くの 決まりは 今までの まま（読むのは だれでも、書くのは 管理者だけ。20261123000000_itquest_settings.sql）。
--
-- **DB に 入れるのは tomy さんの OK の あと**（docs/constraints.md 2026-12-11）。入れる までは、
-- 管理者の 画面で 保存すると「DB に まだ 場所が ありません」と 出て、パスワードは 使えない（ほかは 今までどおり 動く）。

alter table public.itquest_settings
  add column if not exists listen_unlock text not null default '';

alter table public.itquest_settings
  drop constraint if exists itquest_settings_listen_unlock_shape;
alter table public.itquest_settings
  add constraint itquest_settings_listen_unlock_shape
  check (listen_unlock = '' or listen_unlock ~ '^[0-9a-f]{64}$');

comment on column public.itquest_settings.listen_unlock is
  '先生の パスワードの しるし（SHA-256 の 16進。言葉 そのものは 置かない）。空は 決めて いない。';
