-- Erkam İmece Telegram botu: hesap bağlama (15 dk tek kullanımlık kod), bildirim kuyruğu,
-- tetikleyiciler, kullanıcı başına hız sınırı ve pg_cron işleri (akşam 20:00 İstanbul + gönderici).
-- Mevcut e-posta kuyruğu, kanıt kontrolü, itiraz, giriş ve yönetim paneline dokunulmaz.

-- 1) Profil alanları (telefon numarası asla tutulmaz; bağlama kodu yalnız sha256 özet olarak saklanır)
alter table public.profiles
  add column if not exists telegram_id bigint unique,
  add column if not exists telegram_ad text,
  add column if not exists telegram_bagli_at timestamptz,
  add column if not exists tg_kod_hash text,
  add column if not exists tg_kod_bitis timestamptz,
  add column if not exists tg_hatirlatma boolean not null default true,
  add column if not exists tg_onay boolean not null default true;

create index if not exists profiles_tg_kod_idx on public.profiles (tg_kod_hash) where tg_kod_hash is not null;
create index if not exists profiles_tg_aktif_idx on public.profiles (id) where telegram_id is not null;

-- 2) Webhook gizli anahtarı (system_settings RLS açık ve herkese kapalı kalır)
alter table public.system_settings
  add column if not exists telegram_webhook_secret text not null default encode(extensions.gen_random_bytes(32), 'hex');

-- 3) Telegram bildirim kuyruğu (yalnız sunucu / service_role erişir)
create table if not exists public.telegram_kuyrugu (
  id bigint generated always as identity primary key,
  uye uuid not null references public.profiles on delete cascade,
  tur text not null,
  veri jsonb not null default '{}',
  durum text not null default 'bekliyor' check (durum in ('bekliyor','gonderildi','hata','atlandi')),
  deneme int not null default 0,
  sonraki_deneme timestamptz not null default now(),
  hata text,
  created_at timestamptz not null default now(),
  gonderildi_at timestamptz
);

create index if not exists telegram_kuyrugu_bekleyen on public.telegram_kuyrugu (sonraki_deneme, id) where durum = 'bekliyor';
create index if not exists telegram_kuyrugu_uye_idx on public.telegram_kuyrugu (uye);
alter table public.telegram_kuyrugu enable row level security;

-- 4) Telegram kullanıcı başına hız sınırı (yalnız sunucu erişir)
create table if not exists public.telegram_hiz (
  tg_id bigint not null,
  pencere timestamptz not null,
  sayi int not null default 1,
  primary key (tg_id, pencere)
);
alter table public.telegram_hiz enable row level security;

create or replace function public._tg_hiz_kontrol(p_tg_id bigint, p_max int default 20, p_saniye int default 60)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_pencere timestamptz := to_timestamp(floor(extract(epoch from now()) / p_saniye) * p_saniye);
  v_n int;
begin
  insert into public.telegram_hiz (tg_id, pencere, sayi)
  values (p_tg_id, v_pencere, 1)
  on conflict (tg_id, pencere) do update set sayi = public.telegram_hiz.sayi + 1
  returning sayi into v_n;
  return v_n;
end $$;
revoke execute on function public._tg_hiz_kontrol(bigint, int, int) from public, anon, authenticated;

-- 5) İstemci RPC'leri (Hesabım sayfası için; yalnız oturumlu kullanıcı kendi hesabına işlem yapar)
create or replace function public.telegram_kod_olustur()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_kod text;
  v_bitis timestamptz := now() + interval '15 minutes';
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('tg_kod', 10, 300);
  v_kod := replace(translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_ '), ' ', '');
  update public.profiles
     set tg_kod_hash = encode(extensions.digest(v_kod, 'sha256'), 'hex'),
         tg_kod_bitis = v_bitis
   where id = v_uid;
  return jsonb_build_object('kod', v_kod, 'bitis', v_bitis, 'bot', 'ErkamImeceBot');
end $$;
revoke execute on function public.telegram_kod_olustur() from public, anon;
grant execute on function public.telegram_kod_olustur() to authenticated;

create or replace function public.telegram_kaldir()
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('tg_kaldir', 10, 300);
  update public.profiles
     set telegram_id = null,
         telegram_ad = null,
         telegram_bagli_at = null,
         tg_kod_hash = null,
         tg_kod_bitis = null
   where id = v_uid;
end $$;
revoke execute on function public.telegram_kaldir() from public, anon;
grant execute on function public.telegram_kaldir() to authenticated;

create or replace function public.telegram_ayar(p_hatirlatma boolean, p_onay boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('tg_ayar', 30, 60);
  update public.profiles
     set tg_hatirlatma = coalesce(p_hatirlatma, tg_hatirlatma),
         tg_onay = coalesce(p_onay, tg_onay)
   where id = v_uid;
end $$;
revoke execute on function public.telegram_ayar(boolean, boolean) from public, anon;
grant execute on function public.telegram_ayar(boolean, boolean) to authenticated;

-- 6) İç kuyruk yardımcısı (yalnız Telegram bağlı kullanıcılara yazar)
create or replace function public._telegram(p_uye uuid, p_tur text, p_veri jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.telegram_kuyrugu (uye, tur, veri)
  select p_uye, p_tur, coalesce(p_veri, '{}'::jsonb)
  from public.profiles
  where id = p_uye and telegram_id is not null;
$$;
revoke execute on function public._telegram(uuid, text, jsonb) from public, anon, authenticated;

-- 7) Tetikleyiciler (mevcut e-posta ve iş mantığına dokunmayan ek AFTER tetikleyiciler)

-- 7a) Sıradan çıktın / kayıt açıldı
create or replace function public._tg_profil() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.bekleme and not new.bekleme then
    perform public._telegram(new.id, 'kayit_acildi', jsonb_build_object('ad', new.ad));
  end if;
  return new;
end $$;
revoke execute on function public._tg_profil() from public, anon, authenticated;
drop trigger if exists tg_profil on public.profiles;
create trigger tg_profil after update of bekleme on public.profiles for each row execute function public._tg_profil();

-- 7b) Test yarın başlıyor (testçilere + geliştiriciye) ve Test bitti (geliştiriciye özet)
create or replace function public._tg_test() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_app public.apps; m record;
begin
  if new.durum is not distinct from old.durum then return new; end if;
  select * into v_app from public.apps where id = new.app;
  if new.durum = 'suruyor' then
    for m in select uye, durum::text as rol from public.test_members where test = new.id and durum in ('aktif','yedek') loop
      perform public._telegram(m.uye, 'test_basladi_testci', jsonb_build_object(
        'uygulama', v_app.ad,
        'opt_in', v_app.opt_in_link,
        'rol', m.rol,
        'baslangic', to_char(coalesce(new.baslangic, current_date + 1), 'DD.MM.YYYY')
      ));
    end loop;
    perform public._telegram(v_app.sahip, 'test_basladi_gelistirici', jsonb_build_object(
      'uygulama', v_app.ad,
      'bitis', to_char(coalesce(new.baslangic, current_date + 1) + 13, 'DD.MM.YYYY')
    ));
  elsif new.durum = 'bitti' then
    perform public._telegram(v_app.sahip, 'test_bitti', jsonb_build_object(
      'uygulama', v_app.ad,
      'testci', (select count(*) from public.test_members where test = new.id and durum in ('aktif','bitirdi')),
      'onayli', (select count(*) from public.proofs where test = new.id and durum in ('onay','oto_onay')),
      'geri_bildirim', (select count(*) from public.test_members where test = new.id and geri_bildirim_tamam)
    ));
  end if;
  return new;
end $$;
revoke execute on function public._tg_test() from public, anon, authenticated;
drop trigger if exists tg_test on public.tests;
create trigger tg_test after update of durum on public.tests for each row execute function public._tg_test();

-- 7c) Kanıt reddedildi / onaylandı (+1 puan)
create or replace function public._tg_kanit() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ad text;
begin
  if new.durum is not distinct from old.durum then return new; end if;
  if new.durum = 'red' then
    select a.ad into v_ad from public.tests t join public.apps a on a.id = t.app where t.id = new.test;
    perform public._telegram(new.uye, 'kanit_red', jsonb_build_object(
      'uygulama', coalesce(v_ad, ''),
      'gun', new.gun,
      'neden', coalesce(new.ai_sonuc ->> 'aciklama', '')
    ));
  elsif new.durum in ('onay','oto_onay') and old.durum not in ('onay','oto_onay') then
    select a.ad into v_ad from public.tests t join public.apps a on a.id = t.app where t.id = new.test;
    perform public._telegram(new.uye, 'kanit_onay', jsonb_build_object(
      'uygulama', coalesce(v_ad, ''),
      'gun', new.gun,
      'test', new.test
    ));
  end if;
  return new;
end $$;
revoke execute on function public._tg_kanit() from public, anon, authenticated;
drop trigger if exists tg_kanit on public.proofs;
create trigger tg_kanit after update of durum on public.proofs for each row execute function public._tg_kanit();

-- 7d) Testten çıkarıldın (3 gün kaçırma) ve yedekten aktife geçiş
create or replace function public._tg_uye() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ad text;
begin
  if new.durum = 'cikti' and old.durum = 'aktif' then
    select a.ad into v_ad from public.tests t join public.apps a on a.id = t.app where t.id = new.test;
    perform public._telegram(new.uye, 'cikarildin', jsonb_build_object(
      'uygulama', coalesce(v_ad, ''),
      'kazanilan', new.kazanilan
    ));
  elsif new.durum = 'aktif' and old.durum = 'yedek' then
    select a.ad into v_ad from public.tests t join public.apps a on a.id = t.app where t.id = new.test;
    perform public._telegram(new.uye, 'yedekten_aktife', jsonb_build_object(
      'uygulama', coalesce(v_ad, '')
    ));
  end if;
  return new;
end $$;
revoke execute on function public._tg_uye() from public, anon, authenticated;
drop trigger if exists tg_uye on public.test_members;
create trigger tg_uye after update of durum on public.test_members for each row execute function public._tg_uye();

-- 8) Her akşam 20:00 (İstanbul): o gün kanıt yüklemeyen aktif testçilere toplu hatırlatma + eski hız kayıtlarını temizleme
create or replace function public._tg_aksam_hatirlatma()
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_bugun date := (now() at time zone 'Europe/Istanbul')::date;
  v_n int := 0;
  r record;
begin
  delete from public.telegram_hiz where pencere < now() - interval '1 day';

  for r in
    select tm.uye,
           jsonb_agg(
             jsonb_build_object(
               'uygulama', a.ad,
               'gun', (v_bugun - t.baslangic) + 1,
               'kacirilan', tm.kacirilan_ust_uste
             ) order by tm.kacirilan_ust_uste desc, a.ad
           ) as eksikler
    from public.test_members tm
    join public.tests t on t.id = tm.test
    join public.apps a on a.id = t.app
    join public.profiles p on p.id = tm.uye
    where t.durum = 'suruyor'
      and t.baslangic is not null
      and v_bugun >= t.baslangic
      and v_bugun <= t.baslangic + 13
      and tm.durum = 'aktif'
      and p.telegram_id is not null
      and p.tg_hatirlatma = true
      and not exists (
        select 1 from public.proofs pr
        where pr.test = t.id
          and pr.uye = tm.uye
          and pr.gun = (v_bugun - t.baslangic) + 1
          and pr.durum <> 'red'
      )
    group by tm.uye
  loop
    insert into public.telegram_kuyrugu (uye, tur, veri)
    values (r.uye, 'aksam_hatirlatma', jsonb_build_object('eksikler', r.eksikler, 'tarih', to_char(v_bugun, 'DD.MM.YYYY')));
    v_n := v_n + 1;
  end loop;

  return v_n;
end $$;
revoke execute on function public._tg_aksam_hatirlatma() from public, anon, authenticated;

-- 9) pg_cron işleri (varsa önce kaldırıp yeniden kurar)
do $$
begin
  if exists (select 1 from cron.job where jobname = 'imece-telegram') then
    perform cron.unschedule('imece-telegram');
  end if;
  if exists (select 1 from cron.job where jobname = 'imece-telegram-hatirlatma') then
    perform cron.unschedule('imece-telegram-hatirlatma');
  end if;
end $$;

-- Kuyruk gönderici: her dakika (yalnız bekleyen varsa HTTP atar)
select cron.schedule('imece-telegram', '* * * * *', $$
  select net.http_post(
    url := 'https://wpdktslokvltfvzffifn.supabase.co/functions/v1/telegram_gonder',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-anahtar',(select cron_anahtar from public.system_settings where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from public.telegram_kuyrugu where durum = 'bekliyor' and sonraki_deneme <= now());
$$);

-- Akşam hatırlatması: her gün 17:00 UTC = 20:00 Europe/Istanbul (Türkiye kalıcı UTC+3)
select cron.schedule('imece-telegram-hatirlatma', '0 17 * * *', $$
  select public._tg_aksam_hatirlatma();
$$);
