-- ことば チェックで 英語ヒントを 見たかを 答えの 記録（itquest_answers）に 残す。
-- 画面共有レビュー（2026-12-21 #17）。
-- 既存の DB に まだ 入れて いなくても、アプリは 列なしで 動き 続ける（src/lib/answers.ts）。

begin;

alter table public.itquest_answers
  add column if not exists used_en_hint boolean not null default false;

comment on column public.itquest_answers.used_en_hint is
  'ことば チェック等で 英語ヒントを 見てから 答えたか。';

drop function if exists public.itquest_class_answers(text, integer, text, timestamptz);

create function public.itquest_class_answers(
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
  used_en_hint boolean,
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
    a.used_en_hint,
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
