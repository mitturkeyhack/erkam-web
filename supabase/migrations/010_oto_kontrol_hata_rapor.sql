-- 1) Kanıt otomatik kontrolü: temiz kanıt ANINDA onaylanır; şüpheli olan yöneticiye gider; kalan (saati tutmayan) geliştiriciye/24 saate kalır.
alter table public.supheler add column proof uuid references public.proofs on delete cascade;

create or replace function public._kanit_supheli_mi() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_diger uuid;
begin
  select p.uye into v_diger from public.proofs p
   where p.uye <> new.uye and (p.sha256 = new.sha256 or p.phash = new.phash) and p.created_at > now() - interval '30 days' limit 1;
  if v_diger is not null then
    new.supheli := true;
    update public.proofs set supheli = true
     where uye <> new.uye and (sha256 = new.sha256 or phash = new.phash) and durum = 'bekliyor';
    insert into public.supheler (tur, uye, diger, test, proof) values ('ayni_kanit', new.uye, v_diger, new.test, new.id);
  end if;
  return new;
end $$;

create function public._kanit_oto_kontrol() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_gun_tarihi date;
begin
  if new.supheli then return new; end if;
  select t.baslangic + (new.gun - 1) into v_gun_tarihi from public.tests t where t.id = new.test;
  -- Ekran görüntüsünün saati o test gününe (İstanbul saatiyle) ait ve gelecekte değilse: onay
  if new.ekran_saati is not null
     and (new.ekran_saati at time zone 'Europe/Istanbul')::date = v_gun_tarihi
     and new.ekran_saati <= now() + interval '5 minutes' then
    perform public._kanit_onayla(new.id, 'oto_onay');
  end if;
  return new;
end $$;
create trigger proofs_oto_kontrol after insert on public.proofs for each row execute function public._kanit_oto_kontrol();

-- Yönetici şüpheli kanıtları da görür (proof kimliği ile; karar kanit_karar ile, yönetici yetkili)
drop function public.supheli_listesi();
create function public.supheli_listesi()
returns table (id bigint, tur text, uye_ad text, uye_eposta text, diger_ad text, diger_eposta text, uygulama text, tarih timestamptz,
               proof uuid, dosya text, kanit_durum text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where profiles.id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  return query
    select s.id, s.tur, p1.ad, u1.email::text, p2.ad, u2.email::text, a.ad, s.created_at, s.proof, pr.dosya, pr.durum::text
      from public.supheler s
      left join public.profiles p1 on p1.id = s.uye left join auth.users u1 on u1.id = s.uye
      left join public.profiles p2 on p2.id = s.diger left join auth.users u2 on u2.id = s.diger
      left join public.tests t on t.id = s.test left join public.apps a on a.id = t.app
      left join public.proofs pr on pr.id = s.proof
     where not s.bakildi order by s.created_at desc limit 100;
end $$;
revoke execute on function public.supheli_listesi() from public, anon;
grant execute on function public.supheli_listesi() to authenticated;

-- 2) Site hataları yöneticinin ekranına
create table public.hata_kayitlari (
  id bigint generated always as identity primary key,
  sayfa text, mesaj text not null, uye uuid, tarayici text,
  created_at timestamptz not null default now()
);
alter table public.hata_kayitlari enable row level security;

create function public.hata_bildir(p_sayfa text, p_mesaj text, p_tarayici text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_mesaj is null or length(p_mesaj) < 3 then return; end if;
  begin perform public._hiz_siniri('hata:' || coalesce(auth.uid()::text, 'anon'), 20, 60); exception when others then return; end;
  -- Aynı hata son 1 saatte yazıldıysa tekrar yazma
  if exists (select 1 from public.hata_kayitlari where mesaj = left(p_mesaj, 500) and created_at > now() - interval '1 hour') then return; end if;
  insert into public.hata_kayitlari (sayfa, mesaj, uye, tarayici) values (left(p_sayfa, 200), left(p_mesaj, 500), auth.uid(), left(p_tarayici, 200));
end $$;
grant execute on function public.hata_bildir(text, text, text) to anon, authenticated;

create function public.hata_listesi() returns setof public.hata_kayitlari
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  return query select * from public.hata_kayitlari order by created_at desc limit 50;
end $$;
revoke execute on function public.hata_listesi() from public, anon;
grant execute on function public.hata_listesi() to authenticated;

create function public.hata_temizle() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  delete from public.hata_kayitlari;
end $$;
revoke execute on function public.hata_temizle() from public, anon;
grant execute on function public.hata_temizle() to authenticated;

-- 3) Günlük rapor + depolama temizliği (Edge Function gunluk_rapor, her sabah 07:00 İstanbul = 04:00 UTC)
alter table public.system_settings add column cron_anahtar text not null default encode(extensions.gen_random_bytes(24), 'hex');
create extension if not exists pg_net;
select cron.schedule('imece-gunluk-rapor', '0 4 * * *', $$
  select net.http_post(
    url := 'https://wpdktslokvltfvzffifn.supabase.co/functions/v1/gunluk_rapor',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-anahtar', (select cron_anahtar from public.system_settings where id = 1)),
    body := '{}'::jsonb)
$$);
