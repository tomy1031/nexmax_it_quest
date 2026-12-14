-- 入社式の 自己紹介タイム（docs/design/17_自己紹介.md）。
--
-- 1. itquest_jiko: 学生ごとの 記録（状態・ヘンディさんとの やり取りの 文字起こし・日時）。
--    書くのも 読むのも 先生（管理者）だけ。先生の 端末が、教室で 学生 1人ずつ 話した 分を 書く。
--    声（音）は 置かない（文字だけ。docs/constraints.md 2026-12-11）。準備の 答えは 今までの 答えの 記録（itquest_answers）に ある。
-- 2. itquest_jiko_live: 今の 様子（1行だけ）。話して いる 人の 呼び名と 準備で 選んだ カード・「次へ 進む」の 合図。
--    ログインした 人は 読める（学生の 端末が 数秒ごとに 読む）。書くのは 管理者だけ。
-- 3. itquest_jiko_roster(): 先生の 画面の 名簿（学校 × 期生の 呼び名と アバター。管理者だけ）。
--
-- **DB に 入れるのは tomy さんの OK の あと**（docs/constraints.md 2026-12-11）。入れる までは、
-- 記録は 先生の 端末だけに 残り（localStorage）、学生の 画面は 自動では 進まない（「先に 進む」で 進める）。
-- 名簿は 進み具合の 表に 出て いる 学生で 作る。ほかは 今までどおり 動く。

begin;

-- ── 1. 学生ごとの 記録 ──
create table if not exists public.itquest_jiko (
  profile_id uuid primary key references auth.users (id) on delete cascade,
  -- todo = まだ ／ done = 終わった ／ skip = スキップ ／ later = 後日 ／ absent = 欠席
  status text not null default 'todo' check (status in ('todo', 'done', 'skip', 'later', 'absent')),
  -- 先生の 端末で 準備した とき（欠席だった 学生）の 準備の 答え
  prep jsonb check (prep is null or (jsonb_typeof(prep) = 'object' and pg_column_size(prep) < 8000)),
  -- 質問ごとの やり取り [{ q, heard, saved?, reply? }]（聞きとった 文字。点は つけない）
  turns jsonb not null default '[]'::jsonb
    check (jsonb_typeof(turns) = 'array' and pg_column_size(turns) < 16000),
  -- 状態が かわった 日時 [{ at, status }]
  history jsonb not null default '[]'::jsonb
    check (jsonb_typeof(history) = 'array' and pg_column_size(history) < 8000),
  spoke_at timestamptz,
  skip_no bigint,
  -- ヘンディさんが Gemini で 話したか（false = 先生が 質問した。記録は 準備の 文だけ）
  live boolean,
  updated_at timestamptz not null default now()
);

comment on table public.itquest_jiko is
  'NEXMAX IT QUEST の 入社式の 自己紹介タイムの 記録。1人 1行。先生（管理者）だけが 読み書きする。声（音）は 置かない。';

alter table public.itquest_jiko enable row level security;

revoke all on table public.itquest_jiko from public, anon, authenticated;
grant select, insert, update on table public.itquest_jiko to authenticated;

drop policy if exists itquest_jiko_admin_select on public.itquest_jiko;
create policy itquest_jiko_admin_select on public.itquest_jiko
  for select to authenticated using ((select public.is_admin()));

drop policy if exists itquest_jiko_admin_insert on public.itquest_jiko;
create policy itquest_jiko_admin_insert on public.itquest_jiko
  for insert to authenticated with check ((select public.is_admin()));

drop policy if exists itquest_jiko_admin_update on public.itquest_jiko;
create policy itquest_jiko_admin_update on public.itquest_jiko
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ── 2. 今の 様子（1行） ──
create table if not exists public.itquest_jiko_live (
  id boolean primary key default true check (id),
  speaker_id uuid,
  speaker_name text not null default '' check (char_length(speaker_name) <= 60),
  food text check (food is null or food ~ '^[a-z0-9-]{1,40}$'),
  place text check (place is null or place ~ '^[a-z0-9-]{1,40}$'),
  like_card text check (like_card is null or like_card ~ '^[a-z0-9-]{1,40}$'),
  started_at timestamptz,
  released_at timestamptz,
  updated_at timestamptz not null default now()
);

comment on table public.itquest_jiko_live is
  'NEXMAX IT QUEST の 自己紹介タイムの 今の 様子（1行）。話して いる 人の 呼び名・準備の カード・「次へ 進む」の 合図。読むのは ログインした 人、書くのは 管理者。';

insert into public.itquest_jiko_live (id) values (true) on conflict (id) do nothing;

alter table public.itquest_jiko_live enable row level security;

revoke all on table public.itquest_jiko_live from public, anon, authenticated;
grant select, update on table public.itquest_jiko_live to authenticated;

drop policy if exists itquest_jiko_live_select on public.itquest_jiko_live;
create policy itquest_jiko_live_select on public.itquest_jiko_live
  for select to authenticated using (true);

drop policy if exists itquest_jiko_live_admin_update on public.itquest_jiko_live;
create policy itquest_jiko_live_admin_update on public.itquest_jiko_live
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ── 3. 名簿（管理者だけ。呼び名と アバターだけを 返す。メールや 名前の フルは 返さない） ──
create or replace function public.itquest_jiko_roster(p_university text, p_cohort integer)
returns table (id uuid, display_name text, avatar jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    coalesce(nullif(p.display_name, ''), nullif(p.nickname, ''), nullif(p.given_name, ''), p.family_name),
    a.avatar
  from public.profiles p
  left join public.itquest_avatars a on a.profile_id = p.id
  where (select public.is_admin())
    and p.university = p_university
    and p.cohort = p_cohort
  order by p.created_at
  limit 60;
$$;

revoke all on function public.itquest_jiko_roster(text, integer) from public;
revoke all on function public.itquest_jiko_roster(text, integer) from anon;
grant execute on function public.itquest_jiko_roster(text, integer) to authenticated;

commit;
