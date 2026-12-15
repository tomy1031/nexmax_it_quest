-- 生徒の 顔写真の 置き場（docs/design/05_先生の画面.md §12・docs/constraints.md 2026-12-15
-- 「生徒の写真を先生の画面で見られるようにする」。tomy さん「この置き場を作ってよい」）。
--
-- - 非公開（public でない）の バケット itquest-photos。生徒 1人に 1枚、パスは <auth.uid()>/face.webp。
--   端末で 小さくした 画像（長い 辺 256px の webp、20KB ほど。webp を 作れない ブラウザは jpeg）。
-- - 見られる 人: その 生徒 本人と 先生（管理者。public.is_admin()）だけ。ほかの 生徒は 見られない。
--   本人は 自分の フォルダに insert / update / select / delete、管理者は select だけ。
-- - 先生の 画面は 署名付き URL（createSignedUrls・短い 期限）で 読む。Gemini には 送らない。
--
-- **本物の DB に 入れるのは まとめ役が 中身を 確かめて から。** 入れる までは、アップロードが 失敗する だけで
-- （写真は 端末に 残る）、先生の 画面は 名前の 頭文字の 丸を 出す。ほかは 今までどおり 動く。

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('itquest-photos', 'itquest-photos', false, 102400, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

-- 本人: 自分の フォルダ（<auth.uid()>/）の 中だけ。名前は face.webp だけに する。
drop policy if exists itquest_photos_own_insert on storage.objects;
create policy itquest_photos_own_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'itquest-photos'
    and name = (select auth.uid())::text || '/face.webp'
  );

drop policy if exists itquest_photos_own_update on storage.objects;
create policy itquest_photos_own_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'itquest-photos'
    and name = (select auth.uid())::text || '/face.webp'
  )
  with check (
    bucket_id = 'itquest-photos'
    and name = (select auth.uid())::text || '/face.webp'
  );

drop policy if exists itquest_photos_own_select on storage.objects;
create policy itquest_photos_own_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'itquest-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists itquest_photos_own_delete on storage.objects;
create policy itquest_photos_own_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'itquest-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 先生（管理者）: 読む だけ（署名付き URL を 作る ため）。書きかえ・消す ことは しない。
drop policy if exists itquest_photos_admin_select on storage.objects;
create policy itquest_photos_admin_select on storage.objects
  for select to authenticated
  using (bucket_id = 'itquest-photos' and (select public.is_admin()));

commit;
