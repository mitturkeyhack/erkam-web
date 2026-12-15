-- Uygulama logosu (simge): apps.simge sütunu, herkese açık 'simgeler' Storage kovası,
-- simge_ekle RPC'si, uygulama_ekle p_simge desteği, imece_vitrin ve gelistirici_paneli güncellemeleri.

alter table public.apps
  add column if not exists simge text
  check (
    simge is null or (
      length(simge) between 5 and 300
      and position('..' in simge) = 0
      and left(simge, 1) <> '/'
      and right(simge, 1) <> '/'
      and simge ~ '^[a-zA-Z0-9._/-]+$'
    )
  );

-- Herkese açık okuma, yalnız oturumlu kullanıcının kendi klasörüne (<uid>/...) yazma kovası (512 KB, raster image/*)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('simgeler', 'simgeler', true, 524288, array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "simgeler oku: herkese açık" on storage.objects;
create policy "simgeler oku: herkese açık" on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'simgeler');

drop policy if exists "simgeler yükle: kendi klasörüm" on storage.objects;
create policy "simgeler yükle: kendi klasörüm" on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'simgeler'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "simgeler güncelle: kendi klasörüm" on storage.objects;
create policy "simgeler güncelle: kendi klasörüm" on storage.objects for update
  to authenticated
  using (
    bucket_id = 'simgeler'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'simgeler'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "simgeler sil: kendi klasörüm" on storage.objects;
create policy "simgeler sil: kendi klasörüm" on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'simgeler'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Uygulamaya simge ekle / güncelle (yalnız uygulama sahibi, kendi klasöründen)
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
     or p_dosya !~ ('^' || v_uid::text || '/[a-zA-Z0-9._/-]+$') then
    raise exception 'Geçersiz simge dosyası.';
  end if;
  update public.apps set simge = p_dosya where id = p_app;
end $$;
revoke execute on function public.simge_ekle(uuid, text) from public, anon;
grant execute on function public.simge_ekle(uuid, text) to authenticated;

-- uygulama_ekle: isteğe bağlı p_simge desteği (geriye dönük uyumlu default null)
drop function if exists public.uygulama_ekle(text, text, text, text, text);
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
    or v_simge !~ ('^' || v_uid::text || '/[a-zA-Z0-9._/-]+$')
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

-- Vitrin: simge sütunu eklendi (giriş yapmamış ziyaretçiler de logoyu görsün)
drop function if exists public.imece_vitrin();
create function public.imece_vitrin()
returns table (
  test uuid, app uuid, ad text, play_link text, gunluk_soru text, durum public.test_durum,
  baslangic date, kayit_son timestamptz, kisi int, gelistirici text, simge text
)
language sql stable security definer set search_path = '' as $$
  select t.id, a.id, a.ad, a.play_link, a.gunluk_soru, t.durum, t.baslangic, t.kayit_son,
         (select count(*)::int from public.test_members m where m.test = t.id and m.durum in ('kayitli','yedek','aktif','bitirdi')),
         split_part(p.ad, ' ', 1) || coalesce(' ' || left(nullif(split_part(p.ad, ' ', 2), ''), 1) || '.', ''),
         a.simge
  from public.tests t join public.apps a on a.id = t.app join public.profiles p on p.id = a.sahip
  where t.durum in ('kayit','suruyor') and a.sahiplik_onay
  order by t.created_at desc limit 200
$$;
revoke execute on function public.imece_vitrin() from public;
grant execute on function public.imece_vitrin() to anon, authenticated;

-- Geliştirici paneli: simge alanı eklendi
create or replace function public.gelistirici_paneli() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'test', t.id, 'app', a.id, 'ad', a.ad, 'paket', a.package_name, 'simge', a.simge, 'durum', t.durum, 'baslangic', t.baslangic,
    'sahiplik', a.sahiplik_onay,
    'gun', case when t.baslangic is null then 0 else least(14, case when t.baslangic is null or current_date < t.baslangic then 0 else current_date - t.baslangic + 1 end) end,
    'uyeler', (select coalesce(jsonb_agg(jsonb_build_object('uye', m.uye, 'ad', coalesce(nullif(split_part(p.ad, ' ', 1), ''), 'Testçi'),
        'durum', m.durum, 'kazanilan', m.kazanilan, 'geri_bildirim', m.geri_bildirim_tamam) order by m.sira), '[]')
      from public.test_members m join public.profiles p on p.id = m.uye where m.test = t.id),
    'kanitlar', (select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'uye', pr.uye, 'gun', pr.gun, 'durum', pr.durum, 'dosya', pr.dosya,
        'supheli', pr.supheli, 'neden', pr.ai_sonuc ->> 'aciklama', 'zaman', pr.created_at) order by pr.gun, pr.created_at), '[]')
      from public.proofs pr where pr.test = t.id)
  ) order by t.created_at desc), '[]')
  from public.tests t join public.apps a on a.id = t.app
  where a.sahip = auth.uid() and t.durum <> 'iptal'
$$;
revoke execute on function public.gelistirici_paneli() from public, anon;
grant execute on function public.gelistirici_paneli() to authenticated;
