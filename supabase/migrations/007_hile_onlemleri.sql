-- Çoklu hesap / hile önlemleri (veri toplamadan, yalnız elimizdeki bilgiyle)
-- 1) Aynı ekran görüntüsü farklı hesaplardan gelirse kanıt "şüpheli" olur, otomatik onaylanmaz.
alter table public.proofs add column if not exists supheli boolean not null default false;
create index if not exists proofs_phash_idx on public.proofs (phash);

create function public._kanit_supheli_mi() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.proofs p
             where p.uye <> new.uye and (p.sha256 = new.sha256 or p.phash = new.phash)
               and p.created_at > now() - interval '30 days') then
    new.supheli := true;
    update public.proofs set supheli = true
     where uye <> new.uye and (sha256 = new.sha256 or phash = new.phash) and durum = 'bekliyor';
    insert into public.notifications (uye, tur, veri)
      select id, 'supheli_kanit', jsonb_build_object('test', new.test, 'gun', new.gun) from public.profiles where rol = 'yonetici';
  end if;
  return new;
end $$;
create trigger proofs_supheli before insert on public.proofs for each row execute function public._kanit_supheli_mi();

-- Otomatik onay şüphelileri atlar (yönetici bakar)
create or replace function public.oto_onay() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id from public.proofs where durum = 'bekliyor' and not supheli and created_at < now() - interval '24 hours' loop
    perform public._kanit_onayla(r.id, 'oto_onay'); n := n + 1;
  end loop;
  return n;
end $$;

-- 2) Yeni hesap ilk 7 günde en fazla 2 teste katılır; güveni 50'nin altındaki hesap yeni teste giremez.
create function public._katilim_sinirlari() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_p public.profiles;
begin
  select * into v_p from public.profiles where id = new.uye;
  if v_p.guven < 50 then raise exception 'Güven puanın düşük olduğu için şimdilik yeni teste katılamazsın.'; end if;
  if v_p.created_at > now() - interval '7 days'
     and (select count(*) from public.test_members where uye = new.uye) >= 2 then
    raise exception 'Yeni hesaplar ilk 7 gün en fazla 2 teste katılabilir.';
  end if;
  return new;
end $$;
create trigger test_members_sinir before insert on public.test_members for each row execute function public._katilim_sinirlari();
