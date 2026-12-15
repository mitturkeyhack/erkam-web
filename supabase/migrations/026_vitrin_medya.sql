-- Vitrin medyası: herkese açık 'vitrin' Storage kovası (<uid>/simge/... ve <uid>/ornek/...),
-- simge_ekle + uygulama_ekle + ornek_gorsel_ekle doğrulamaları, imece_vitrin() içine ornek_gorseller eklenmesi.

-- 1) Herkese açık okuma, yalnız oturumlu kullanıcının kendi klasörüne (<uid>/...) yazma kovası (512 KB, image/*)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vitrin', 'vitrin', true, 524288, array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "vitrin oku: herkese açık" on storage.objects;
create policy "vitrin oku: herkese açık" on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'vitrin');

drop policy if exists "vitrin yükle: kendi klasörüm" on storage.objects;
create policy "vitrin yükle: kendi klasörüm" on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'vitrin'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "vitrin güncelle: kendi klasörüm" on storage.objects;
create policy "vitrin güncelle: kendi klasörüm" on storage.objects for update
  to authenticated
  using (
    bucket_id = 'vitrin'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'vitrin'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "vitrin sil: kendi klasörüm" on storage.objects;
create policy "vitrin sil: kendi klasörüm" on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'vitrin'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 2) simge_ekle: yol <uid>/simge/... biçiminde, yalnız uygulama sahibi, hız sınırlı
create or replace function public.simge_ekle(p_app uuid, p_dosya text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('simge:' || v_uid::text, 10, 60);
  if not exists (select 1 from public.apps where id = p_app and sahip = v_uid) then
    raise exception 'Uygulama bulunamadı.';
  end if;
  if p_dosya is null or length(p_dosya) < 5 or length(p_dosya) > 300
     or position('..' in p_dosya) > 0
     or right(p_dosya, 1) = '/'
     or p_dosya !~ ('^' || v_uid::text || '/simge/[a-zA-Z0-9._/-]+$') then
    raise exception 'Geçersiz simge dosyası.';
  end if;
  update public.apps set simge = p_dosya where id = p_app;
end $$;
revoke execute on function public.simge_ekle(uuid, text) from public, anon;
grant execute on function public.simge_ekle(uuid, text) to authenticated;

-- 3) uygulama_ekle: p_simge <uid>/simge/... doğrulaması (default null geriye dönük uyumlu)
create or replace function public.uygulama_ekle(
  p_ad text,
  p_package text,
  p_opt_in_link text,
  p_gizlilik_link text,
  p_gunluk_soru text default null,
  p_simge text default null
)
returns table (test uuid, app uuid, kod text)
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_p public.profiles; v_app uuid; v_test uuid; v_kod text; v_simge text;
begin
  perform public._bakim_kontrol();
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('uygulama_ekle:' || v_uid, 5, 3600);
  v_simge := nullif(trim(coalesce(p_simge, '')), '');
  if v_simge is not null and (
    length(v_simge) > 300
    or position('..' in v_simge) > 0
    or right(v_simge, 1) = '/'
    or v_simge !~ ('^' || v_uid::text || '/simge/[a-zA-Z0-9._/-]+$')
  ) then
    raise exception 'Geçersiz simge dosyası.';
  end if;
  select * into v_p from public.profiles where id = v_uid for update;
  if not v_p.test_acabilir then raise exception 'Daha önce bir testi bıraktığın için yeni test açamazsın.'; end if;
  if v_p.puan < 0 then raise exception 'Borcun kapanmadan yeni uygulama açamazsın (bakiye: %).', v_p.puan; end if;
  delete from public.apps a where a.sahip = v_uid and not a.sahiplik_onay;
  if exists (select 1 from public.tests t join public.apps a on a.id = t.app
             where a.sahip = v_uid and t.durum in ('kayit','suruyor','durdu')) then
    raise exception 'Süren bir testin varken yeni uygulama açamazsın.';
  end if;
  v_kod := 'ERKAM-' || upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 4));
  insert into public.apps (sahip, ad, package_name, play_link, opt_in_link, gizlilik_link, sahiplik_kodu, gunluk_soru, simge)
  values (v_uid, trim(p_ad), p_package, 'https://play.google.com/store/apps/details?id=' || p_package, p_opt_in_link,
          p_gizlilik_link, v_kod, nullif(trim(coalesce(p_gunluk_soru, '')), ''), v_simge)
  returning id into v_app;
  insert into public.tests (app) values (v_app) returning id into v_test;
  return query select v_test, v_app, v_kod;
end $$;
revoke execute on function public.uygulama_ekle(text, text, text, text, text, text) from public, anon;
grant execute on function public.uygulama_ekle(text, text, text, text, text, text) to authenticated;

-- 4) ornek_gorsel_ekle: vitrin kovası (<uid>/ornek/...) ve eski kanitlar yollarıyla uyumlu, sıkı yol kontrolü
create or replace function public.ornek_gorsel_ekle(p_app uuid, p_dosyalar text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); d text; v_list text[] := coalesce(p_dosyalar, '{}');
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('ornek:' || v_uid::text, 10, 60);
  if not exists (select 1 from public.apps where id = p_app and sahip = v_uid) then
    raise exception 'Uygulama bulunamadı.';
  end if;
  if coalesce(array_length(v_list, 1), 0) > 4 then
    raise exception 'En fazla 4 görsel.';
  end if;
  foreach d in array v_list loop
    if d is null or length(d) < 5 or length(d) > 300
       or position('..' in d) > 0
       or right(d, 1) = '/'
       or d !~ ('^' || v_uid::text || '/ornek/[a-zA-Z0-9._/-]+$') then
      raise exception 'Geçersiz dosya.';
    end if;
  end loop;
  update public.apps set ornek_gorseller = v_list where id = p_app;
end $$;
revoke execute on function public.ornek_gorsel_ekle(uuid, text[]) from public, anon;
grant execute on function public.ornek_gorsel_ekle(uuid, text[]) to authenticated;

-- 5) imece_vitrin(): simge ve ornek_gorseller alanları (giriş yapmamış ziyaretçiler de vitrinde görsün)
drop function if exists public.imece_vitrin();
create function public.imece_vitrin()
returns table (
  test uuid, app uuid, ad text, play_link text, gunluk_soru text, durum public.test_durum,
  baslangic date, kayit_son timestamptz, kisi int, gelistirici text, simge text, ornek_gorseller text[]
)
language sql stable security definer set search_path = '' as $$
  select t.id, a.id, a.ad, a.play_link, a.gunluk_soru, t.durum, t.baslangic, t.kayit_son,
         (select count(*)::int from public.test_members m where m.test = t.id and m.durum in ('kayitli','yedek','aktif','bitirdi')),
         split_part(p.ad, ' ', 1) || coalesce(' ' || left(nullif(split_part(p.ad, ' ', 2), ''), 1) || '.', ''),
         a.simge,
         coalesce(a.ornek_gorseller, '{}')
  from public.tests t join public.apps a on a.id = t.app join public.profiles p on p.id = a.sahip
  where t.durum in ('kayit','suruyor') and a.sahiplik_onay
  order by t.created_at desc limit 200
$$;
revoke execute on function public.imece_vitrin() from public;
grant execute on function public.imece_vitrin() to anon, authenticated;
