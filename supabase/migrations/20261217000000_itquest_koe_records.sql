-- 宿題の「声で 言う（1分）」の 記録（docs/design/04_ことばと読む補助.md §14）。
--
-- itquest_koe_records: 学生 × 質問の セット（content/homework.json の speaks の id）の 記録 1つ。
-- record（jsonb）: 状態（まだ・終わった・スキップ・後日・欠席）・状態が かわった 日時・質問ごとの 文字起こし・
-- 先生が 付けた 評価（言えた・もう1回）と その 日時。形は src/lib/koe.ts の KoeRecord。
-- 書くのも 読むのも 先生（管理者）だけ。先生の 端末が、教室で 学生が 話した あとに 書く。
-- 声（音）は 置かない（文字と 状態と 日時だけ。docs/constraints.md 2026-12-11）。
--
-- **入れるのは tomy さんの OK の あと。** それまでは、記録は 先生の 端末だけに 残る（localStorage）。
-- 画面には「この 端末だけに 保存して います」と 出る。

begin;

create table if not exists public.itquest_koe_records (
  profile_id uuid not null references auth.users (id) on delete cascade,
  -- content/homework.json の speaks の id（k9・k16 など）
  set_id text not null check (set_id ~ '^[a-z0-9-]{1,40}$'),
  record jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (profile_id, set_id)
);

comment on table public.itquest_koe_records is
  'NEXMAX IT QUEST の 宿題の「声で 言う（1分）」の 記録（状態・文字起こし・言えた／もう1回）。先生（管理者）だけが 読み書きする。声（音）は 置かない。';

alter table public.itquest_koe_records enable row level security;

revoke all on table public.itquest_koe_records from public, anon, authenticated;
grant select, insert, update, delete on table public.itquest_koe_records to authenticated;

drop policy if exists itquest_koe_records_admin_select on public.itquest_koe_records;
create policy itquest_koe_records_admin_select on public.itquest_koe_records
  for select to authenticated using ((select public.is_admin()));

drop policy if exists itquest_koe_records_admin_insert on public.itquest_koe_records;
create policy itquest_koe_records_admin_insert on public.itquest_koe_records
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists itquest_koe_records_admin_update on public.itquest_koe_records;
create policy itquest_koe_records_admin_update on public.itquest_koe_records
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists itquest_koe_records_admin_delete on public.itquest_koe_records;
create policy itquest_koe_records_admin_delete on public.itquest_koe_records
  for delete to authenticated using ((select public.is_admin()));

commit;
