-- 学生の 進み具合（先生が クラスの 一覧で 見る）と、先生が 決める「今日は ここまで」。
-- docs/design/05_先生の画面.md（改善点まとめ B-2・B-3。docs/企画メモ/2026-12-07_改善点まとめ.md）。
--
-- ## DB に 入れた 日
-- まだ 入れて いない（academy と 同じ DB なので、tomy さんの OK を もらってから 入れる）。
-- 入れる 前は、アプリは 何も 送らない（表が 無い ときの エラー 42P01 / PGRST205 は アプリが 飲みこむ。src/lib/progress.ts）。
--
-- ## 入れる 前に 確かめた こと（2026-12-07）
-- 手元の 一時的な Postgres 16（本物の DB では ない）に、profiles・is_admin()・itquest_settings の 代わりを 置いて 流し、次を 見た:
-- 本人だけが 自分の 行を 作れる・上書きできる／ほかの 人の 行は 読めない・作れない／消せない／ログインして いない 人は 何も できない／
-- 始めた 時・終えた 時は DB の 時計／読み直しの あとも 数が 下がらない／管理者だけが クラスの 分を 読める。
--
-- ## 何を 持つか
-- 学生 1人 × 場面 1つで 1行。場面を 始めた 時・終えた 時・出た ヒントの 段・不正解の 数・押した 言葉・ことば チェックの 結果。
-- 文や 声は 持たない（数と 言葉の id だけ）。
--
-- ## 負荷
-- 書くのは 節目だけ（場面の 始め・終わり・ことば チェックの あと。間は 30秒に 1回まで）。
-- 20人が 1時間 遊んで、数百回の 書きこみ。無料の 枠の 中。

begin;

create table if not exists public.itquest_progress (
  profile_id uuid not null references auth.users (id) on delete cascade,
  stage_id text not null check (stage_id ~ '^[a-z0-9-]{1,40}$'),
  section_id text not null check (section_id ~ '^[a-z0-9-]{1,60}$'),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- 出た ヒントの いちばん 深い 段（0〜3。止まると 25秒・45秒・70秒で 出る）
  hint_level smallint not null default 0 check (hint_level between 0 and 3),
  -- 不正解の 回数（台本の 判定と、ことば チェック）
  wrong smallint not null default 0 check (wrong between 0 and 999),
  -- 押した 言葉（content/words.json の id → 見た 段 1〜4）
  words jsonb not null default '{}'::jsonb
    check (jsonb_typeof(words) = 'object' and pg_column_size(words) < 4000),
  -- ことば チェック（正解の 数・問題の 数）
  check_ok smallint check (check_ok between 0 and 9),
  check_total smallint check (check_total between 0 and 9),
  updated_at timestamptz not null default now(),
  primary key (profile_id, stage_id, section_id)
);

comment on table public.itquest_progress is
  'NEXMAX IT QUEST の 学生の 進み具合。学生 1人 × 場面 1つで 1行。本人だけが 書き、先生（管理者）は itquest_class_progress() で クラスの 分を 読む。';

alter table public.itquest_progress enable row level security;

-- できる ことを しぼる: ログインして いない 人（anon）は 何も できない。ログインした 人は 読む・作る・上書きだけ（消せない）。
revoke all on table public.itquest_progress from public, anon, authenticated;
grant select, insert, update on table public.itquest_progress to authenticated;

-- きまり: 本人は 自分の 行を 読める・作れる・上書きできる。消す きまりは 置かない（消せない）。
drop policy if exists itquest_progress_select_own on public.itquest_progress;
create policy itquest_progress_select_own on public.itquest_progress
  for select to authenticated using (profile_id = (select auth.uid()));

drop policy if exists itquest_progress_insert_own on public.itquest_progress;
create policy itquest_progress_insert_own on public.itquest_progress
  for insert to authenticated with check (profile_id = (select auth.uid()));

drop policy if exists itquest_progress_update_own on public.itquest_progress;
create policy itquest_progress_update_own on public.itquest_progress
  for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

-- 時刻は DB が 押す（端末の 時計を 使わない）
create or replace function public.itquest_progress_stamp()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.started_at := now();
    -- 終えた 時も DB が 押す（端末が 送った 値は「終えた」の 合図と して だけ 使う）
    if new.finished_at is not null then
      new.finished_at := now();
    end if;
  else
    -- アプリが started_at を 送ったら（値は null）「場面に 入りなおした」。始めた 時を いまに する（src/lib/progress.ts）。
    -- upsert では excluded.started_at が 上の INSERT の 分で now() に なって 届くので、「old と ちがう か」で 見る。
    -- 送って いなければ old の まま。端末の 時計の 値は 使わない（どの 値が 来ても now() に する）。
    if new.started_at is distinct from old.started_at then
      new.started_at := now();
    else
      new.started_at := old.started_at;
    end if;
    -- 終えた 時も DB が 押す。一度 終えた 場面を やり直しても、終えた 時は 消さない。
    -- 入りなおして（始めた 時が 終えた 時より 後）もう一度 終えたら、終えた 時を いまに する。
    if new.finished_at is null then
      new.finished_at := old.finished_at;
    elsif old.finished_at is not null and old.finished_at >= new.started_at then
      new.finished_at := old.finished_at;
    else
      new.finished_at := now();
    end if;
    -- ページを 読み直すと、端末の 数は 0 から 数え直しに なる。DB の 数は 下げない（大きい ほうを 残す）。
    new.hint_level := greatest(old.hint_level, new.hint_level);
    new.wrong := greatest(old.wrong, new.wrong);
    new.words := old.words || new.words;
    new.check_ok := coalesce(new.check_ok, old.check_ok);
    new.check_total := coalesce(new.check_total, old.check_total);
  end if;
  return new;
end;
$$;

drop trigger if exists itquest_progress_stamp on public.itquest_progress;
create trigger itquest_progress_stamp
  before insert or update on public.itquest_progress
  for each row execute function public.itquest_progress_stamp();

-- ── 先生（管理者）が クラス（学校 × 期生）の 進み具合を 読む ──
-- 返すのは 呼び名と 数だけ（メールや 名前の フルは 返さない）。管理者で ない 人には 何も 返さない。
create or replace function public.itquest_class_progress(p_university text, p_cohort integer)
returns table (
  profile_id uuid,
  display_name text,
  stage_id text,
  section_id text,
  started_at timestamptz,
  finished_at timestamptz,
  hint_level smallint,
  wrong smallint,
  words jsonb,
  check_ok smallint,
  check_total smallint,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    coalesce(nullif(p.display_name, ''), nullif(p.nickname, ''), nullif(p.given_name, ''), p.family_name),
    g.stage_id,
    g.section_id,
    g.started_at,
    g.finished_at,
    g.hint_level,
    g.wrong,
    g.words,
    g.check_ok,
    g.check_total,
    g.updated_at
  from public.profiles p
  left join public.itquest_progress g on g.profile_id = p.id
  where (select public.is_admin())
    and p.university = p_university
    and p.cohort = p_cohort
  order by p.created_at, g.stage_id, g.section_id
  limit 2000;
$$;

revoke all on function public.itquest_class_progress(text, integer) from public;
revoke all on function public.itquest_class_progress(text, integer) from anon;
grant execute on function public.itquest_class_progress(text, integer) to authenticated;

-- ── 「今日は ここまで」（先生が 管理者の 画面で 決める） ──
-- { "stage1": "s08-platform" } は「ステージ1は、場面 s08-platform の 終わりまで 進める」。書いて いない ステージは 止めない。
alter table public.itquest_settings
  add column if not exists open_until jsonb not null default '{}'::jsonb;

alter table public.itquest_settings
  drop constraint if exists itquest_settings_open_until_shape;
alter table public.itquest_settings
  add constraint itquest_settings_open_until_shape
  check (jsonb_typeof(open_until) = 'object' and pg_column_size(open_until) < 2000);

commit;
