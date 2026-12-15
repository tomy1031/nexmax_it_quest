-- 宿題の スキットの 発表の 記録（docs/design/04_ことばと読む補助.md §13）。
--
-- itquest_skit_records: 学生 × スキットの 状態（言えた・もう1回）。「まだ」は 行を 消す。
-- 書くのも 読むのも 先生（管理者）だけ。先生の 端末が、教室で ペアが 言った あとに 付ける。
-- 声（音）は 置かない（状態と 日時だけ。docs/constraints.md 2026-12-11）。
--
-- tomy さんの OK（2026-12-15）で DB に 入れた。表が つながらない ときは、記録は 先生の 端末だけに 残る（localStorage）。
-- 画面には「この 端末だけに 保存して います」と 出る。

begin;

create table if not exists public.itquest_skit_records (
  profile_id uuid not null references auth.users (id) on delete cascade,
  -- content/homework.json の スキットの id
  skit_id text not null check (skit_id ~ '^[a-z0-9-]{1,40}$'),
  -- ok = 言えた ／ again = もう1回
  status text not null check (status in ('ok', 'again')),
  updated_at timestamptz not null default now(),
  primary key (profile_id, skit_id)
);

comment on table public.itquest_skit_records is
  'NEXMAX IT QUEST の 宿題の スキットの 発表の 記録（言えた・もう1回）。先生（管理者）だけが 読み書きする。声（音）は 置かない。';

alter table public.itquest_skit_records enable row level security;

revoke all on table public.itquest_skit_records from public, anon, authenticated;
grant select, insert, update, delete on table public.itquest_skit_records to authenticated;

drop policy if exists itquest_skit_records_admin_select on public.itquest_skit_records;
create policy itquest_skit_records_admin_select on public.itquest_skit_records
  for select to authenticated using ((select public.is_admin()));

drop policy if exists itquest_skit_records_admin_insert on public.itquest_skit_records;
create policy itquest_skit_records_admin_insert on public.itquest_skit_records
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists itquest_skit_records_admin_update on public.itquest_skit_records;
create policy itquest_skit_records_admin_update on public.itquest_skit_records
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists itquest_skit_records_admin_delete on public.itquest_skit_records;
create policy itquest_skit_records_admin_delete on public.itquest_skit_records
  for delete to authenticated using ((select public.is_admin()));

commit;
