-- 002: hız sınırı + kalan İmece kuralları + zamanlı işler (pg_cron)

-- ---------- Hız sınırı (kullanıcı başına, sabit pencere) ----------
create table public.rate_limits (
  uye uuid not null,
  anahtar text not null,
  pencere timestamptz not null,
  sayi int not null default 0,
  primary key (uye, anahtar, pencere)
);
alter table public.rate_limits enable row level security;   -- politikası yok: kimse doğrudan okuyamaz

create function public._hiz_siniri(p_anahtar text, p_max int, p_saniye int)
returns void language plpgsql security definer set search_path = '' as $$
declare v_pencere timestamptz := to_timestamp(floor(extract(epoch from now()) / p_saniye) * p_saniye); v_n int;
begin
  insert into public.rate_limits (uye, anahtar, pencere, sayi) values (auth.uid(), p_anahtar, v_pencere, 1)
  on conflict (uye, anahtar, pencere) do update set sayi = public.rate_limits.sayi + 1
  returning sayi into v_n;
  if v_n > p_max then raise exception 'Çok hızlı denedin; biraz bekleyip tekrar dene.' using errcode = 'P0429'; end if;
end $$;

-- Mevcut fonksiyonlara sınır: başına bir satır eklemek için sarmalayıcı yerine tetik noktaları
create or replace function public._bakim_kontrol() returns void language plpgsql set search_path = '' as $$
begin
  if (select bakim_modu from public.system_settings where id = 1) then
    raise exception 'Bakım modu açık; biraz sonra tekrar dene.';
  end if;
  if auth.uid() is not null then
    perform public._hiz_siniri('genel', 30, 60);      -- dakikada en fazla 30 işlem
  end if;
end $$;

-- ---------- Geri bildirim (14. gün bonusu) ----------
create function public.geri_bildirim_gonder(p_test uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_t public.tests; v_m public.test_members;
begin
  perform public._bakim_kontrol();
  select * into v_t from public.tests where id = p_test;
  select * into v_m from public.test_members where test = p_test and uye = auth.uid() for update;
  if not found or v_m.durum not in ('aktif','bitirdi') then raise exception 'Bu testte değilsin.'; end if;
  if v_m.geri_bildirim_tamam then return; end if;
  if v_t.durum = 'suruyor' and current_date - v_t.baslangic + 1 < 14 then
    raise exception 'Geri bildirim 14. gün açılır.';
  end if;
  update public.test_members set geri_bildirim_tamam = true where test = p_test and uye = auth.uid();
  if v_m.durum = 'bitirdi' then   -- test bitmişse bonus hemen
    update public.test_members set kazanilan = kazanilan + 1 where test = p_test and uye = auth.uid();
    perform public._puan_ekle(auth.uid(), 1, 'Tamamlama bonusu', p_test);
  end if;
end $$;

-- ---------- Geliştirici testi bırakır ----------
create function public.testi_birak(p_test uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_t public.tests; v_sahip uuid; r record;
begin
  select * into v_t from public.tests where id = p_test for update;
  select sahip into v_sahip from public.apps where id = v_t.app;
  if v_sahip is distinct from auth.uid() then raise exception 'Bu test senin değil.'; end if;
  if v_t.durum = 'kayit' then
    if now() < v_t.kayit_son then raise exception 'Kayıt 10 gün dolmadan iptal edilemez.'; end if;
    update public.tests set durum = 'iptal' where id = p_test;          -- kimse kaybetmez
    return;
  end if;
  if v_t.durum not in ('suruyor','durdu') then raise exception 'Bu test zaten bitmiş.'; end if;
  update public.tests set durum = 'kapandi' where id = p_test;
  update public.profiles set test_acabilir = false, guven = greatest(guven - 30, 0) where id = v_sahip;
  for r in select uye, kazanilan from public.test_members where test = p_test and durum = 'aktif' loop
    if r.kazanilan < 15 then        -- testçinin kalan günleri + bonus ödenir
      perform public._puan_ekle(r.uye, 15 - r.kazanilan, 'Geliştirici testi bıraktı: tam ödeme', p_test);
    end if;
    update public.test_members set durum = 'bitirdi', kazanilan = 15 where test = p_test and uye = r.uye;
    insert into public.notifications (uye, tur, veri) values (r.uye, 'test_kapandi_odendi', jsonb_build_object('test', p_test));
  end loop;
end $$;

-- ---------- Günlük iş: kaçırılan gün, yedek, bitiş ----------
create function public.gunluk_isler() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t record; m record; v_dun int; v_cikan int := 0; v_biten int := 0; v_yedek uuid;
begin
  for t in select * from public.tests where durum = 'suruyor' and baslangic < current_date for update loop
    v_dun := current_date - t.baslangic;             -- dünün gün numarası (1..14)
    if v_dun between 1 and 14 then
      for m in select * from public.test_members tm where tm.test = t.id and tm.durum = 'aktif'
               and not exists (select 1 from public.proofs p where p.test = t.id and p.uye = tm.uye and p.gun = v_dun) loop
        update public.test_members set kacirilan_ust_uste = kacirilan_ust_uste + 1
          where test = t.id and uye = m.uye returning * into m;
        if m.kacirilan_ust_uste >= 3 then
          update public.test_members set durum = 'cikti' where test = t.id and uye = m.uye;
          update public.profiles set guven = greatest(guven - 10, 0) where id = m.uye;
          insert into public.notifications (uye, tur, veri) values (m.uye, 'testten_cikarildin', jsonb_build_object('test', t.id));
          select uye into v_yedek from public.test_members where test = t.id and durum = 'yedek' order by sira limit 1;
          if v_yedek is not null then
            update public.test_members set durum = 'aktif' where test = t.id and uye = v_yedek;
            insert into public.notifications (uye, tur, veri) values (v_yedek, 'yedekten_aktife', jsonb_build_object('test', t.id));
          end if;
          v_cikan := v_cikan + 1;
        end if;
      end loop;
    end if;
    if v_dun >= 14 then                               -- 14 gün tamam
      update public.tests set durum = 'bitti' where id = t.id;
      for m in select * from public.test_members where test = t.id and durum = 'aktif' loop
        update public.test_members set durum = 'bitirdi' where test = t.id and uye = m.uye;
        if m.geri_bildirim_tamam then
          update public.test_members set kazanilan = kazanilan + 1 where test = t.id and uye = m.uye;
          perform public._puan_ekle(m.uye, 1, 'Tamamlama bonusu', t.id);
        end if;
      end loop;
      update public.test_members set durum = 'cikti' where test = t.id and durum = 'yedek';  -- kullanılmayan yedekler serbest
      v_biten := v_biten + 1;
    end if;
  end loop;
  delete from public.rate_limits where pencere < now() - interval '1 day';
  return jsonb_build_object('cikarilan', v_cikan, 'biten_test', v_biten);
end $$;

revoke execute on function public._hiz_siniri(text,int,int), public.gunluk_isler() from public, anon, authenticated;
revoke execute on function public.geri_bildirim_gonder(uuid), public.testi_birak(uuid) from public, anon;

-- ---------- Zamanlı işler ----------
create extension if not exists pg_cron;
select cron.schedule('imece-gunluk', '30 21 * * *', $$select public.gunluk_isler()$$);   -- 00:30 İstanbul
select cron.schedule('imece-oto-onay', '7 * * * *', $$select public.oto_onay()$$);        -- saatte bir
