-- İmece e-postaları (tasarım: ImeceEpostalar.dc.html, onaylı 2026-12-15). Olaylar kuyruğa yazılır,
-- Edge Function eposta_gonder her 2 dakikada kuyruğu Gmail SMTP ile gönderir (dil: profiles.dil, tr değilse İngilizce).
create table public.eposta_kuyrugu (
  id bigint generated always as identity primary key,
  uye uuid not null references public.profiles on delete cascade,
  tur text not null, veri jsonb not null default '{}',
  durum text not null default 'bekliyor' check (durum in ('bekliyor','gonderildi','hata','atlandi')),
  deneme int not null default 0, hata text, created_at timestamptz not null default now(), gonderildi_at timestamptz);
create index eposta_kuyrugu_bekleyen on public.eposta_kuyrugu (id) where durum = 'bekliyor';
alter table public.eposta_kuyrugu enable row level security;

create function public._eposta(p_uye uuid, p_tur text, p_veri jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.eposta_kuyrugu (uye, tur, veri) values (p_uye, p_tur, coalesce(p_veri, '{}'::jsonb)) $$;
revoke execute on function public._eposta(uuid, text, jsonb) from public, anon, authenticated;

-- 1) Hoş geldin: sırasız açılan hesap ya da sırası gelen
create function public._ep_profil() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and not coalesce(new.bekleme, false)) or (tg_op = 'UPDATE' and old.bekleme and not new.bekleme) then
    perform public._eposta(new.id, 'hos_geldin', jsonb_build_object('ad', new.ad));
  end if;
  return new;
end $$;
create trigger ep_profil after insert or update of bekleme on public.profiles for each row execute function public._ep_profil();

-- 2) Uygulama vitrinde
create function public._ep_app() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(old.sahiplik_onay, false) and new.sahiplik_onay then
    perform public._eposta(new.sahip, 'vitrinde', jsonb_build_object('uygulama', new.ad,
      'n', (select count(*) from public.test_members m join public.tests t on t.id = m.test where t.app = new.id and t.durum = 'kayit')));
  end if;
  return new;
end $$;
create trigger ep_app after update of sahiplik_onay on public.apps for each row execute function public._ep_app();

-- 3) Test başladı / bitti
create function public._ep_test() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_app public.apps; m record;
begin
  if new.durum is not distinct from old.durum then return new; end if;
  select * into v_app from public.apps where id = new.app;
  if new.durum = 'suruyor' then
    for m in select uye from public.test_members where test = new.id and durum in ('aktif','yedek') loop
      perform public._eposta(m.uye, 'test_basladi_testci', jsonb_build_object('uygulama', v_app.ad));
    end loop;
    perform public._eposta(v_app.sahip, 'test_basladi_gelistirici', jsonb_build_object('uygulama', v_app.ad,
      'bitis', to_char(coalesce(new.baslangic, current_date) + 13, 'DD.MM.YYYY')));
  elsif new.durum = 'bitti' then
    perform public._eposta(v_app.sahip, 'test_bitti', jsonb_build_object('uygulama', v_app.ad,
      'testci', (select count(*) from public.test_members where test = new.id and durum in ('aktif','bitirdi')),
      'onayli', (select count(*) from public.proofs where test = new.id and durum in ('onay','oto_onay')),
      'geri_bildirim', (select count(*) from public.test_members where test = new.id and geri_bildirim_tamam)));
  end if;
  return new;
end $$;
create trigger ep_test after update of durum on public.tests for each row execute function public._ep_test();

-- 4) Kanıt onaylanmadı
create function public._ep_kanit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.durum = 'red' and old.durum is distinct from 'red' then
    perform public._eposta(new.uye, 'kanit_red', jsonb_build_object(
      'uygulama', (select a.ad from public.tests t join public.apps a on a.id = t.app where t.id = new.test),
      'gun', new.gun, 'neden', coalesce(new.ai_sonuc ->> 'aciklama', '')));
  end if;
  return new;
end $$;
create trigger ep_kanit after update of durum on public.proofs for each row execute function public._ep_kanit();

-- 5) Testten çıkarıldın
create function public._ep_uye() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.durum = 'cikti' and old.durum is distinct from 'cikti' then
    perform public._eposta(new.uye, 'cikarildin', jsonb_build_object(
      'uygulama', (select a.ad from public.tests t join public.apps a on a.id = t.app where t.id = new.test),
      'kazanilan', new.kazanilan, 'guven', (select guven from public.profiles where id = new.uye)));
  end if;
  return new;
end $$;
create trigger ep_uye after update of durum on public.test_members for each row execute function public._ep_uye();

-- Gönderici: her 2 dakikada bir
select cron.schedule('imece-eposta', '*/2 * * * *', $$
  select net.http_post(url := 'https://wpdktslokvltfvzffifn.supabase.co/functions/v1/eposta_gonder',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-anahtar',(select cron_anahtar from public.system_settings where id = 1)),
    body := '{}'::jsonb, timeout_milliseconds := 30000)
  where exists (select 1 from public.eposta_kuyrugu where durum = 'bekliyor') $$);
