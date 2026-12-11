-- 学生の 答えの 記録（先生が「回答の 様子」を 見て、授業の 方針を 決める）。
-- docs/design/05_先生の画面.md §7〜§9。
-- tomy さん 2026-12-11「データベースについて、管理画面をしっかり作って生徒の回答状況を管理して授業の方針を決める参考にしたいです。」
--
-- ## DB に 入れた 日
-- 2026-12-11（tomy さんの OK「全部足します」を もらって 入れた）。
--
-- ## 入れた あとに 本物の DB で 確かめた こと（2026-12-11。試した 行は 残して いない）
-- 本人だけが 自分の 行を 足せる・読める／ほかの 人の 行は 足せない・読めない／書きかえ・消すのは だれも できない／
-- ログインして いない 人は 何も できない／時刻は DB の 時計／1日の 上限を こえた 分は 入らない／
-- 管理者だけが クラスの 分（呼び名つき）を 読める。
--
-- ## 何を 持つか
-- 1行 = 学生が 1回 答えた こと（選んだ・書いた・話した・聞きとった・言葉・した こと）。足すだけ（書きかえない・消さない）。
-- 2026-12-07 の「数と 言葉の id だけ」は、上の 指示で 置きかえた: 書いた 文と、声の 聞きとりの 文字は 送る。**声（音）は 送らない。**
-- 先生の 画面に 出すのは 呼び名だけ（メール・名前の フルは 出さない）。
--
-- ## 負荷
-- 20人が 1時間 遊んで 数千行（1行 300バイトほど）。無料の 枠の 中。1人 1日 5,000行を こえた 分は 入れない（こわれた 端末・いたずらで 表が ふくらむのを 止める）。

begin;

create table if not exists public.itquest_answers (
  id bigint generated always as identity primary key,
  profile_id uuid not null references auth.users (id) on delete cascade,
  stage_id text not null check (stage_id ~ '^[a-z0-9-]{1,40}$'),
  section_id text not null check (section_id ~ '^[a-z0-9-]{1,60}$'),
  -- choice = 選ぶ ／ write = 書く ／ speak = 話す ／ listen = 聞きとる ／ word = 言葉 ／ task = する こと（3D の 中で 押す など）
  kind text not null check (kind in ('choice', 'write', 'speak', 'listen', 'word', 'task')),
  -- 問題の id（同じ 問題を 学生の 間で まとめる ための 名前）
  item_id text not null check (char_length(item_id) between 1 and 120),
  -- 学生が 見た 問題の 文（先生の 画面に そのまま 出す）
  label text not null default '' check (char_length(label) <= 200),
  -- 学生の 答え（選んだ 文・書いた 文・聞きとった 文字）
  answer text not null default '' check (char_length(answer) <= 800),
  -- ok = 正解 ／ part = おしい（△）／ ng = 不正解
  result text not null check (result in ('ok', 'part', 'ng')),
  -- その 問題の 何回目の 答えか（端末が 数える）
  try smallint not null default 1 check (try between 1 and 99),
  -- rule = 決まりで 判定 ／ ai = Gemini（使う 人の キー）で 判定
  judge text not null default 'rule' check (judge in ('rule', 'ai')),
  created_at timestamptz not null default now()
);

comment on table public.itquest_answers is
  'NEXMAX IT QUEST の 学生の 答えの 記録。1行 = 1回の 答え。本人が 足すだけ（書きかえない・消さない）。先生（管理者）は itquest_class_answers() で クラスの 分を 読む。';

create index if not exists itquest_answers_profile_time on public.itquest_answers (profile_id, created_at desc);
create index if not exists itquest_answers_stage_time on public.itquest_answers (stage_id, created_at desc);

alter table public.itquest_answers enable row level security;

-- できる ことを しぼる: ログインして いない 人（anon）は 何も できない。ログインした 人は 読む・足すだけ。
revoke all on table public.itquest_answers from public, anon, authenticated;
grant select, insert on table public.itquest_answers to authenticated;

drop policy if exists itquest_answers_select_own on public.itquest_answers;
create policy itquest_answers_select_own on public.itquest_answers
  for select to authenticated using (profile_id = (select auth.uid()));

drop policy if exists itquest_answers_insert_own on public.itquest_answers;
create policy itquest_answers_insert_own on public.itquest_answers
  for insert to authenticated with check (profile_id = (select auth.uid()));

-- 時刻は DB が 押す。1人 1日 5,000行を こえた 分は 入れない（何も 言わずに 捨てる。アプリは 止めない）。
-- 表の 持ち主の 権限で 数える（本人の 行だけを 数えるので、ほかの 人の ことは 分からない）。
create or replace function public.itquest_answers_stamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.created_at := now();
  if (
    select count(*) from public.itquest_answers a
    where a.profile_id = new.profile_id and a.created_at > now() - interval '1 day'
  ) >= 5000 then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function public.itquest_answers_stamp() from public, anon, authenticated;

drop trigger if exists itquest_answers_stamp on public.itquest_answers;
create trigger itquest_answers_stamp
  before insert on public.itquest_answers
  for each row execute function public.itquest_answers_stamp();

-- ── 先生（管理者）が クラス（学校 × 期生）の 答えを 読む ──
-- p_stage が null なら 全部の ステージ。p_since が null なら 全部の 期間。新しい 順に 10,000行まで。
-- 返すのは 呼び名と 答えだけ（メールや 名前の フルは 返さない）。管理者で ない 人には 何も 返さない。
create or replace function public.itquest_class_answers(
  p_university text,
  p_cohort integer,
  p_stage text default null,
  p_since timestamptz default null
)
returns table (
  id bigint,
  profile_id uuid,
  display_name text,
  stage_id text,
  section_id text,
  kind text,
  item_id text,
  label text,
  answer text,
  result text,
  try smallint,
  judge text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.id,
    p.id,
    coalesce(nullif(p.display_name, ''), nullif(p.nickname, ''), nullif(p.given_name, ''), p.family_name),
    a.stage_id,
    a.section_id,
    a.kind,
    a.item_id,
    a.label,
    a.answer,
    a.result,
    a.try,
    a.judge,
    a.created_at
  from public.itquest_answers a
  join public.profiles p on p.id = a.profile_id
  where (select public.is_admin())
    and p.university = p_university
    and p.cohort = p_cohort
    and (p_stage is null or a.stage_id = p_stage)
    and (p_since is null or a.created_at >= p_since)
  order by a.created_at desc, a.id desc
  limit 10000;
$$;

revoke all on function public.itquest_class_answers(text, integer, text, timestamptz) from public;
revoke all on function public.itquest_class_answers(text, integer, text, timestamptz) from anon;
grant execute on function public.itquest_class_answers(text, integer, text, timestamptz) to authenticated;

commit;
