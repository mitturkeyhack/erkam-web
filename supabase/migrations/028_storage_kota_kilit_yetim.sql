-- 028: vitrin kovası kotası (kişi başı 10 dosya, yalnız simge/ ve ornek/), listeleme kapatıldı,
-- süren testte dosya kilidi, yetim dosya RPC'leri (yalnız service_role).

-- Kullanıcının vitrin klasöründeki dosya sayısı
create or replace function public._vitrin_dosya_sayisi()
returns integer language sql stable security definer set search_path to '' as $$
  select count(*)::int from storage.objects
  where bucket_id = 'vitrin' and (storage.foldername(name))[1] = auth.uid()::text
$$;

-- Dosya, süren testi olan bir uygulamaya bağlı mı?
-- suruyor/durdu her zaman kilitli; kayit ise uygulama vitrine çıktıysa (sahiplik_onay) kilitli
-- (ekleme akışında uygulama_ekle'den sonra örnekler yükleniyor, o an sahiplik henüz onaysız).
create or replace function public._vitrin_kilitli_app(p_app uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.tests t join public.apps a on a.id = t.app
    where t.app = p_app
      and (t.durum in ('suruyor', 'durdu') or (t.durum = 'kayit' and coalesce(a.sahiplik_onay, false)))
  )
$$;

create or replace function public._vitrin_kilitli(p_ad text)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.apps a
    where (a.simge = p_ad or p_ad = any (coalesce(a.ornek_gorseller, '{}')))
      and public._vitrin_kilitli_app(a.id)
  )
$$;

revoke all on function public._vitrin_dosya_sayisi() from public, anon;
revoke all on function public._vitrin_kilitli_app(uuid) from public, anon;
revoke all on function public._vitrin_kilitli(text) from public, anon;
grant execute on function public._vitrin_dosya_sayisi() to authenticated;
grant execute on function public._vitrin_kilitli_app(uuid) to authenticated;
grant execute on function public._vitrin_kilitli(text) to authenticated;

-- Politikalar
drop policy if exists "vitrin oku: herkese açık" on storage.objects;
drop policy if exists "vitrin yükle: kendi klasörüm" on storage.objects;
drop policy if exists "vitrin güncelle: kendi klasörüm" on storage.objects;
drop policy if exists "vitrin sil: kendi klasörüm" on storage.objects;

-- Sahip yalnız kendi klasörünü görür (upsert için gerekli); başkası listeleyemez.
create policy "vitrin oku: kendi klasörüm" on storage.objects for select to authenticated
  using (bucket_id = 'vitrin' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "vitrin yükle: kendi klasörüm" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'vitrin'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] in ('simge', 'ornek')
    and array_length(storage.foldername(name), 1) = 2
    and public._vitrin_dosya_sayisi() < 10
  );

create policy "vitrin güncelle: kendi klasörüm" on storage.objects for update to authenticated
  using (bucket_id = 'vitrin' and (storage.foldername(name))[1] = (select auth.uid())::text
         and not public._vitrin_kilitli(name))
  with check (bucket_id = 'vitrin' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (storage.foldername(name))[2] in ('simge', 'ornek')
         and not public._vitrin_kilitli(name));

create policy "vitrin sil: kendi klasörüm" on storage.objects for delete to authenticated
  using (bucket_id = 'vitrin' and (storage.foldername(name))[1] = (select auth.uid())::text
         and not public._vitrin_kilitli(name));

-- RPC'lere kilit
create or replace function public.simge_ekle(p_app uuid, p_dosya text)
returns void language plpgsql security definer set search_path to '' as $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('simge:' || v_uid::text, 10, 60);
  if not exists (select 1 from public.apps where id = p_app and sahip = v_uid) then
    raise exception 'Uygulama bulunamadı.';
  end if;
  if public._vitrin_kilitli_app(p_app) then
    raise exception 'vitrin_kilitli: Test sürerken logo değiştirilemez.';
  end if;
  if p_dosya is null or length(p_dosya) < 5 or length(p_dosya) > 300
     or position('..' in p_dosya) > 0
     or right(p_dosya, 1) = '/'
     or p_dosya !~ ('^' || v_uid::text || '/simge/[a-zA-Z0-9._/-]+$') then
    raise exception 'Geçersiz simge dosyası.';
  end if;
  update public.apps set simge = p_dosya where id = p_app;
end $function$;

create or replace function public.ornek_gorsel_ekle(p_app uuid, p_dosyalar text[])
returns void language plpgsql security definer set search_path to '' as $function$
declare v_uid uuid := auth.uid(); d text; v_list text[] := coalesce(p_dosyalar, '{}');
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('ornek:' || v_uid::text, 10, 60);
  if not exists (select 1 from public.apps where id = p_app and sahip = v_uid) then
    raise exception 'Uygulama bulunamadı.';
  end if;
  if public._vitrin_kilitli_app(p_app) then
    raise exception 'vitrin_kilitli: Test sürerken örnek ekranlar değiştirilemez.';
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
end $function$;

-- Yetim dosyalar (yalnız service_role)
create or replace function public.vitrin_yetim_dosyalar()
returns table(ad text, boyut bigint) language sql stable security definer set search_path to '' as $$
  select o.name, coalesce((o.metadata->>'size')::bigint, 0)
  from storage.objects o
  where o.bucket_id = 'vitrin'
    and o.created_at < now() - interval '2 days'
    and not exists (select 1 from public.apps a
                    where a.simge = o.name or o.name = any (coalesce(a.ornek_gorseller, '{}')))
$$;

create or replace function public.kanit_yetim_dosyalar()
returns table(ad text, boyut bigint) language sql stable security definer set search_path to '' as $$
  select o.name, coalesce((o.metadata->>'size')::bigint, 0)
  from storage.objects o
  where o.bucket_id = 'kanitlar'
    and o.created_at < now() - interval '2 days'
    and not exists (select 1 from public.proofs p where p.dosya = o.name)
    and not exists (select 1 from public.apps a
                    where a.sahiplik_gorsel = o.name or o.name = any (coalesce(a.ornek_gorseller, '{}'))
                       or a.simge = o.name)
    and not exists (select 1 from public.itirazlar i where i.ek_dosya = o.name)
$$;

revoke all on function public.vitrin_yetim_dosyalar() from public, anon, authenticated;
revoke all on function public.kanit_yetim_dosyalar() from public, anon, authenticated;
grant execute on function public.vitrin_yetim_dosyalar() to service_role;
grant execute on function public.kanit_yetim_dosyalar() to service_role;
