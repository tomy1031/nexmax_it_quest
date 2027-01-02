-- 確かめながら 取った メモの 置き場（docs/design/35_オフラインの確認.md §5。tomy さん 2027-01-02
-- 「supabaseに保存して一括で対応できるとありがたい」）。
--
-- itquest_test_memos: 管理者 × メモ 1つ。どの 端末で 取っても 1か所に 集まり、まとめて 直せる。
-- - memo（jsonb）: 場所・画面の 文・書いた 文・声を 文字に した 物・急ぐ 順・端末。形は src/lib/test-memo/memo.ts の Memo。
-- - shots: 画面の 絵（小さくした JPEG の base64。1つ 100KB ほど・6枚まで）。終わった・やらない メモでは 消す。
-- - state: todo（やること）・done（終わった）・gone（やらない）。
-- - reply: 直した 人が 書く「何を 直したか」。
-- - rev: 最後に かえた 時（ミリ秒）。新しい 方を 正と する（端末どうしが 上書きし合わない）。
-- 読み書き できるのは、管理者 本人の 行だけ。**声（音）は 置かない**（端末の 中だけ）。
--
-- **入れるのは tomy さんの OK の あと。** それまでは、メモは 端末だけに 残り、ほかは 同じに 動く。

begin;

create table if not exists public.itquest_test_memos (
  profile_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^m[0-9]{10,16}$'),
  rev bigint not null,
  state text not null default 'todo' check (state in ('todo', 'done', 'gone')),
  memo jsonb not null default '{}'::jsonb check (octet_length(memo::text) < 200000),
  shots text[] check (cardinality(shots) <= 6),
  reply text not null default '' check (length(reply) < 4000),
  created_at timestamptz not null default now(),
  primary key (profile_id, id)
);

comment on table public.itquest_test_memos is
  'NEXMAX IT QUEST を 管理者が 確かめながら 取った メモ（文字と 画面の 絵）。本人の 行だけ 読み書き できる。声（音）は 置かない。';

alter table public.itquest_test_memos enable row level security;

revoke all on table public.itquest_test_memos from public, anon, authenticated;
grant select, insert, update, delete on table public.itquest_test_memos to authenticated;

drop policy if exists itquest_test_memos_own on public.itquest_test_memos;
create policy itquest_test_memos_own on public.itquest_test_memos
  for all to authenticated
  using (profile_id = (select auth.uid()) and (select public.is_admin()))
  with check (profile_id = (select auth.uid()) and (select public.is_admin()));

commit;
