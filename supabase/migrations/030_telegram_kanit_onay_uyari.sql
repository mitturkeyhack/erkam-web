-- 030: Telegram botu — (1) bottan kanıt yükleme, (2) geliştiriciye bottan onay/ret, (3) öğlen testten çıkma uyarısı.

alter table public.profiles add column if not exists tg_gelistirici boolean not null default true;

-- Birden çok testi olan testçinin attığı fotoğraf, hangi test için olduğu seçilene kadar burada bekler.
create table if not exists public.telegram_bekleyen_kanit (
  tg_id bigint primary key,
  file_id text not null check (length(file_id) between 10 and 300),
  cevap text check (cevap is null or length(cevap) <= 200),
  zaman timestamptz not null default now()
);
alter table public.telegram_bekleyen_kanit enable row level security; -- politika yok: yalnız sunucu

-- (1) Kanıt ekle (sunucu, Telegram'dan). kanit_gonder ile aynı kurallar; kullanıcıyı telegram_id'den bulur.
create or replace function public.tg_kanit_gonder(p_tg_id bigint, p_test uuid, p_dosya text, p_sha256 text, p_phash text, p_ekran_saati timestamptz, p_cevap text)
returns uuid language plpgsql security definer set search_path to '' as $function$
declare v_uid uuid; v_t public.tests; v_gun int; v_id uuid;
begin
  perform public._bakim_kontrol();
  select id into v_uid from public.profiles where telegram_id = p_tg_id;
  if v_uid is null then raise exception 'bagli_degil'; end if;
  select * into v_t from public.tests where id = p_test;
  if v_t.durum is distinct from 'suruyor' then raise exception 'test_kapali'; end if;
  if not exists (select 1 from public.test_members where test = p_test and uye = v_uid and durum = 'aktif') then raise exception 'aktif_degil'; end if;
  if p_dosya is null or p_dosya not like v_uid::text || '/' || p_test::text || '/%' or position('..' in p_dosya) > 0 then raise exception 'gecersiz_dosya'; end if;
  v_gun := current_date - v_t.baslangic + 1;
  if v_gun < 1 or v_gun > 14 then raise exception 'gun_degil'; end if;
  if exists (select 1 from public.proofs where test = p_test and uye = v_uid and gun = v_gun and durum <> 'red') then raise exception 'zaten_var'; end if;
  if exists (select 1 from public.proofs where sha256 = p_sha256) then raise exception 'ayni_gorsel'; end if;
  insert into public.proofs (test, uye, gun, dosya, sha256, phash, ekran_saati, cevap)
  values (p_test, v_uid, v_gun, p_dosya, p_sha256, p_phash, p_ekran_saati, nullif(left(coalesce(p_cevap, ''), 200), ''))
  returning id into v_id;
  update public.test_members set kacirilan_ust_uste = 0 where test = p_test and uye = v_uid;
  return v_id;
end $function$;

-- Testçinin bugün kanıt bekleyen testleri (bot için)
create or replace function public.tg_bugun_testler(p_tg_id bigint)
returns table(test uuid, uygulama text, gun int, soru text, uye uuid) language sql stable security definer set search_path to '' as $$
  select t.id, a.ad, (current_date - t.baslangic + 1)::int, a.gunluk_soru, p.id
  from public.profiles p
  join public.test_members m on m.uye = p.id and m.durum = 'aktif'
  join public.tests t on t.id = m.test and t.durum = 'suruyor' and t.baslangic is not null
  join public.apps a on a.id = t.app
  where p.telegram_id = p_tg_id
    and current_date - t.baslangic + 1 between 1 and 14
    and not exists (select 1 from public.proofs pr where pr.test = t.id and pr.uye = p.id and pr.gun = current_date - t.baslangic + 1 and pr.durum <> 'red')
  order by a.ad
$$;

-- (2) Geliştirici bottan karar verir. Yalnız uygulamanın sahibi; kanıt hâlâ bekliyorsa.
create or replace function public.tg_kanit_karar(p_tg_id bigint, p_proof uuid, p_onay boolean)
returns text language plpgsql security definer set search_path to '' as $function$
declare v_uid uuid; v_sahip uuid; v_durum text;
begin
  select id into v_uid from public.profiles where telegram_id = p_tg_id;
  if v_uid is null then return 'bagli_degil'; end if;
  select a.sahip, pr.durum::text into v_sahip, v_durum from public.proofs pr join public.tests t on t.id = pr.test join public.apps a on a.id = t.app where pr.id = p_proof;
  if v_sahip is null then return 'yok'; end if;
  if v_sahip <> v_uid then return 'yetkisiz'; end if;
  if v_durum <> 'bekliyor' then return 'zaten:' || v_durum; end if;
  if p_onay then perform public._kanit_onayla(p_proof, 'onay');
  else update public.proofs set durum = 'red', karar_at = now() where id = p_proof and durum = 'bekliyor';
  end if;
  return case when p_onay then 'onay' else 'red' end;
end $function$;

-- Gemini kararı belirsiz/şüpheli kalınca geliştiriciye haber
create or replace function public._tg_gelistirici_kanit() returns trigger language plpgsql security definer set search_path to '' as $function$
declare v_sahip uuid; v_ad text; v_testci text; v_ister boolean;
begin
  if new.durum <> 'bekliyor' or new.ai_at is null or old.ai_at is not null then return new; end if;
  select a.sahip, a.ad into v_sahip, v_ad from public.tests t join public.apps a on a.id = t.app where t.id = new.test;
  select coalesce(tg_gelistirici, true) into v_ister from public.profiles where id = v_sahip;
  if not coalesce(v_ister, false) then return new; end if;
  select coalesce(nullif(split_part(ad, ' ', 1), ''), 'Testçi') into v_testci from public.profiles where id = new.uye;
  perform public._telegram(v_sahip, 'gelistirici_kanit', jsonb_build_object(
    'proof', new.id, 'uygulama', coalesce(v_ad, ''), 'gun', new.gun, 'testci', v_testci,
    'neden', coalesce(new.ai_sonuc ->> 'aciklama', ''), 'supheli', coalesce(new.supheli, false), 'dosya', new.dosya));
  return new;
end $function$;
drop trigger if exists tg_gelistirici_kanit on public.proofs;
create trigger tg_gelistirici_kanit after update of ai_at on public.proofs for each row execute function public._tg_gelistirici_kanit();

-- (3) Öğlen 12:00 uyarısı: üst üste 2 gün kaçıran ve bugün de yüklemeyen aktif testçiler
create or replace function public._tg_ogle_uyari() returns integer language plpgsql security definer set search_path to '' as $function$
declare v_bugun date := (now() at time zone 'Europe/Istanbul')::date; v_n int := 0; r record;
begin
  for r in
    select tm.uye, jsonb_agg(jsonb_build_object('uygulama', a.ad, 'gun', (v_bugun - t.baslangic) + 1) order by a.ad) as testler
    from public.test_members tm
    join public.tests t on t.id = tm.test
    join public.apps a on a.id = t.app
    join public.profiles p on p.id = tm.uye
    where t.durum = 'suruyor' and t.baslangic is not null
      and v_bugun between t.baslangic and t.baslangic + 13
      and tm.durum = 'aktif' and tm.kacirilan_ust_uste >= 2
      and p.telegram_id is not null and p.tg_hatirlatma = true
      and not exists (select 1 from public.proofs pr where pr.test = t.id and pr.uye = tm.uye and pr.gun = (v_bugun - t.baslangic) + 1 and pr.durum <> 'red')
    group by tm.uye
  loop
    insert into public.telegram_kuyrugu (uye, tur, veri) values (r.uye, 'kacirma_uyari', jsonb_build_object('testler', r.testler));
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

revoke all on function public.tg_kanit_gonder(bigint, uuid, text, text, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.tg_bugun_testler(bigint) from public, anon, authenticated;
revoke all on function public.tg_kanit_karar(bigint, uuid, boolean) from public, anon, authenticated;
revoke all on function public._tg_ogle_uyari() from public, anon, authenticated;
grant execute on function public.tg_kanit_gonder(bigint, uuid, text, text, text, timestamptz, text) to service_role;
grant execute on function public.tg_bugun_testler(bigint) to service_role;
grant execute on function public.tg_kanit_karar(bigint, uuid, boolean) to service_role;
grant execute on function public._tg_ogle_uyari() to service_role;

-- 12:00 İstanbul = 09:00 UTC
select cron.unschedule('imece-telegram-ogle') where exists (select 1 from cron.job where jobname = 'imece-telegram-ogle');
select cron.schedule('imece-telegram-ogle', '0 9 * * *', $$select public._tg_ogle_uyari()$$);
