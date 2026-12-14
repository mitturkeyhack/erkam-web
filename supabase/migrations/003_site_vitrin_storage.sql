-- HENÜZ UYGULANMADI (2026-12-14: otomatik mod engelledi, kullanıcı onayı bekliyor)
-- Vitrin: açık testler + kişi sayısı (kişisel bilgi yok)
create function public.imece_vitrin()
returns table (test uuid, app uuid, ad text, play_link text, gunluk_soru text, durum public.test_durum,
               baslangic date, kayit_son timestamptz, kisi int, gelistirici text)
language sql stable security definer set search_path = '' as $$
  select t.id, a.id, a.ad, a.play_link, a.gunluk_soru, t.durum, t.baslangic, t.kayit_son,
         (select count(*)::int from public.test_members m where m.test = t.id and m.durum in ('kayitli','yedek','aktif','bitirdi')),
         split_part(p.ad, ' ', 1) || coalesce(' ' || left(nullif(split_part(p.ad, ' ', 2), ''), 1) || '.', '')
  from public.tests t join public.apps a on a.id = t.app join public.profiles p on p.id = a.sahip
  where t.durum in ('kayit','suruyor')
  order by t.created_at desc limit 200
$$;
grant execute on function public.imece_vitrin() to anon, authenticated;

-- Kanıt görselleri: özel kova, herkes yalnız kendi klasörüne (uid/...) yükler
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kanitlar', 'kanitlar', false, 307200, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "kanıt yükle: kendi klasörüm" on storage.objects for insert to authenticated
  with check (bucket_id = 'kanitlar' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "kanıt oku: kendim ya da geliştirici" on storage.objects for select to authenticated
  using (bucket_id = 'kanitlar' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.proofs pr join public.tests t on t.id = pr.test join public.apps a on a.id = t.app
               where pr.dosya = name and a.sahip = (select auth.uid()))
    or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.rol = 'yonetici')));

-- Sahibe yönetici rolü
update public.profiles set rol = 'yonetici'
where id in (select id from auth.users where email = 'erkamsocialmedya@gmail.com');
