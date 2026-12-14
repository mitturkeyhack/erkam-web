-- Erkam İmece — Faz 1 çekirdek (Supabase projesi: erkam-web / wpdktslokvltfvzffifn)
-- Puan modeli "Önce aç, testle öde" (onaylandı 2026-12-14):
--  * Başlangıç puanı yok. İlk uygulama puansız açılır.
--  * Test başlayınca (15 kişi dolunca) geliştiricinin puanı -225 düşer (borç, en fazla -225).
--  * Testçi: onaylı her gün +1 hemen hesabına; 14. gün + geri bildirim = +1 bonus (tam test 15).
--  * Borç kapanmadan (puan < 0) yeni uygulama açılmaz.
--  * 3 gün üst üste kaçıran çıkar, kazandığı günler kalır, güveni düşer, yerine yedek girer.
--  * Geliştirici bırakırsa: güveni düşer, yeni test açamaz; testçilerin kalan günleri yine ödenir.
-- Puan/durum değişiklikleri SADECE aşağıdaki security definer fonksiyonlarla yapılır; istemci tablolara yazamaz.

create extension if not exists pgcrypto;

-- ---------- Ayarlar ----------
create table public.system_settings (
  id int primary key default 1 check (id = 1),
  kayit_acik boolean not null default true,
  bakim_modu boolean not null default false
);
insert into public.system_settings default values;

-- ---------- Profiller ----------
create type public.uye_rol as enum ('uye', 'kidemli', 'yonetici');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  ad text not null default '',
  dil text not null default 'tr' check (dil in ('tr','en')),
  saat_dilimi text not null default 'Europe/Istanbul',
  puan int not null default 0 check (puan >= -225),
  rol public.uye_rol not null default 'uye',
  google_group_onay boolean not null default false,
  guven int not null default 100 check (guven between 0 and 100),
  test_acabilir boolean not null default true,   -- testi bırakan geliştirici false olur
  hatirlatma boolean not null default true,
  silme_tarihi timestamptz,                       -- 7 günlük vazgeçme süresi
  created_at timestamptz not null default now()
);

-- Yeni kullanıcıya otomatik profil
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, ad)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Uygulamalar ve testler ----------
create table public.apps (
  id uuid primary key default gen_random_uuid(),
  sahip uuid not null references public.profiles on delete cascade,
  ad text not null check (char_length(ad) between 2 and 60),
  package_name text not null unique check (package_name ~ '^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$'),
  play_link text not null check (play_link like 'https://play.google.com/store/apps/details?id=%'),
  opt_in_link text not null check (opt_in_link like 'https://play.google.com/apps/testing/%'),
  sahiplik_kodu text not null,
  sahiplik_onay boolean not null default false,
  gunluk_soru text,
  created_at timestamptz not null default now()
);

create type public.test_durum as enum ('kayit', 'suruyor', 'durdu', 'bitti', 'kapandi', 'iptal');

create table public.tests (
  id uuid primary key default gen_random_uuid(),
  app uuid not null references public.apps on delete cascade,
  durum public.test_durum not null default 'kayit',
  borc int not null default 225,
  baslangic date,
  kayit_son timestamptz not null default now() + interval '10 days',
  durdu_at timestamptz,
  created_at timestamptz not null default now()
);

create type public.uye_durum as enum ('kayitli', 'yedek', 'aktif', 'cikti', 'bitirdi');

create table public.test_members (
  test uuid references public.tests on delete cascade,
  uye uuid references public.profiles on delete cascade,
  sira int not null,                    -- 1–12 asıl, 13–15 yedek
  durum public.uye_durum not null default 'kayitli',
  kazanilan int not null default 0,     -- bu testten aldığı puan (onaylı günler + bonus)
  kacirilan_ust_uste int not null default 0,
  geri_bildirim_tamam boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (test, uye)
);

create type public.kanit_durum as enum ('bekliyor', 'onay', 'red', 'oto_onay', 'itiraz');

create table public.proofs (
  id uuid primary key default gen_random_uuid(),
  test uuid not null, uye uuid not null,
  gun int not null check (gun between 1 and 14),
  dosya text,
  sha256 text not null,
  phash text not null,
  ekran_saati timestamptz,
  cevap text,
  durum public.kanit_durum not null default 'bekliyor',
  karar_at timestamptz,
  created_at timestamptz not null default now(),
  unique (test, uye, gun),
  foreign key (test, uye) references public.test_members on delete cascade
);
create index proofs_sha_idx on public.proofs (sha256);
create index proofs_bekleyen_idx on public.proofs (created_at) where durum = 'bekliyor';

create table public.appeals (
  proof uuid primary key references public.proofs on delete cascade,
  oylar jsonb not null default '[]',
  sonuc boolean,
  created_at timestamptz not null default now()
);

create table public.puan_hareketleri (
  id bigint generated always as identity primary key,
  uye uuid not null references public.profiles on delete cascade,
  miktar int not null,
  neden text not null,
  test uuid references public.tests on delete set null,
  created_at timestamptz not null default now()
);
create index puan_hareketleri_uye_idx on public.puan_hareketleri (uye, created_at desc);

create table public.notifications (
  id bigint generated always as identity primary key,
  uye uuid not null references public.profiles on delete cascade,
  tur text not null,
  veri jsonb not null default '{}',
  okundu boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_uye_idx on public.notifications (uye, created_at desc);

-- ---------- RLS: yalnız okuma; yazma fonksiyonlarla ----------
alter table public.system_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.apps enable row level security;
alter table public.tests enable row level security;
alter table public.test_members enable row level security;
alter table public.proofs enable row level security;
alter table public.appeals enable row level security;
alter table public.puan_hareketleri enable row level security;
alter table public.notifications enable row level security;

create policy "ayarlar herkese açık" on public.system_settings for select using (true);
create policy "kendi profilim" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "uygulamalar herkese açık" on public.apps for select using (true);
create policy "testler herkese açık" on public.tests for select using (true);
create policy "kendi üyeliğim / testimin üyeleri" on public.test_members for select to authenticated using (
  (select auth.uid()) = uye
  or (select auth.uid()) = (select a.sahip from public.tests t join public.apps a on a.id = t.app where t.id = test_members.test));
create policy "kendi kanıtım / geliştiricisiyim" on public.proofs for select to authenticated using (
  (select auth.uid()) = uye
  or (select auth.uid()) = (select a.sahip from public.tests t join public.apps a on a.id = t.app where t.id = proofs.test));
create policy "kendi hareketlerim" on public.puan_hareketleri for select to authenticated using ((select auth.uid()) = uye);
create policy "kendi bildirimlerim" on public.notifications for select to authenticated using ((select auth.uid()) = uye);

-- Kullanıcının değiştirebileceği güvenli profil alanları
create function public.profil_guncelle(p_ad text, p_dil text, p_saat_dilimi text, p_hatirlatma boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set
    ad = coalesce(nullif(trim(p_ad), ''), ad),
    dil = coalesce(p_dil, dil),
    saat_dilimi = coalesce(p_saat_dilimi, saat_dilimi),
    hatirlatma = coalesce(p_hatirlatma, hatirlatma)
  where id = auth.uid();
end $$;

-- ---------- Yardımcılar ----------
create function public._puan_ekle(p_uye uuid, p_miktar int, p_neden text, p_test uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set puan = puan + p_miktar where id = p_uye;
  insert into public.puan_hareketleri (uye, miktar, neden, test) values (p_uye, p_miktar, p_neden, p_test);
end $$;

create function public._bakim_kontrol() returns void language plpgsql set search_path = '' as $$
begin
  if (select bakim_modu from public.system_settings where id = 1) then
    raise exception 'Bakım modu açık; biraz sonra tekrar dene.';
  end if;
end $$;

-- ---------- Uygulama ekle (Önce aç) ----------
create function public.uygulama_ekle(p_ad text, p_package text, p_play_link text, p_opt_in_link text, p_gunluk_soru text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_p public.profiles; v_app uuid; v_test uuid;
begin
  perform public._bakim_kontrol();
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into v_p from public.profiles where id = v_uid for update;
  if not v_p.test_acabilir then raise exception 'Daha önce bir testi bıraktığın için yeni test açamazsın.'; end if;
  if v_p.puan < 0 then raise exception 'Borcun kapanmadan yeni uygulama açamazsın (bakiye: %).', v_p.puan; end if;
  if exists (select 1 from public.tests t join public.apps a on a.id = t.app
             where a.sahip = v_uid and t.durum in ('kayit','suruyor','durdu')) then
    raise exception 'Süren bir testin varken yeni uygulama açamazsın.';
  end if;
  insert into public.apps (sahip, ad, package_name, play_link, opt_in_link, sahiplik_kodu, gunluk_soru)
  values (v_uid, trim(p_ad), p_package, p_play_link, p_opt_in_link,
          'ERKAM-' || upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 4)), p_gunluk_soru)
  returning id into v_app;
  insert into public.tests (app) values (v_app) returning id into v_test;
  return v_test;
end $$;

-- ---------- Teste katıl (kilitli) ----------
create function public.teste_katil(p_test uuid)
returns public.uye_durum language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_t public.tests; v_sahip uuid; v_n int; v_durum public.uye_durum;
begin
  perform public._bakim_kontrol();
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into v_t from public.tests where id = p_test for update;   -- aynı anda 16. kişi giremez
  if not found or v_t.durum <> 'kayit' then raise exception 'Bu teste kayıt kapalı.'; end if;
  select sahip into v_sahip from public.apps where id = v_t.app;
  if v_sahip = v_uid then raise exception 'Kendi uygulamanı test edemezsin.'; end if;
  if exists (select 1 from public.test_members where test = p_test and uye = v_uid) then
    raise exception 'Bu teste zaten kayıtlısın.';
  end if;
  select count(*) into v_n from public.test_members where test = p_test;
  if v_n >= 15 then raise exception 'Test dolu.'; end if;
  v_durum := case when v_n < 12 then 'kayitli' else 'yedek' end;
  insert into public.test_members (test, uye, sira, durum) values (p_test, v_uid, v_n + 1, v_durum);

  if v_n + 1 = 15 then   -- doldu: yarın herkes için başlar, geliştirici borçlanır
    update public.tests set durum = 'suruyor', baslangic = current_date + 1 where id = p_test;
    update public.test_members set durum = 'aktif' where test = p_test and durum = 'kayitli';
    perform public._puan_ekle(v_sahip, -v_t.borc, 'Test başladı: 15 testçi', p_test);
    insert into public.notifications (uye, tur, veri)
      select uye, 'test_basladi', jsonb_build_object('test', p_test) from public.test_members where test = p_test
      union all select v_sahip, 'test_basladi', jsonb_build_object('test', p_test);
  end if;
  return v_durum;
end $$;

-- ---------- Kayıt döneminde testten ayrıl ----------
create function public.testten_ayril(p_test uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select durum from public.tests where id = p_test) <> 'kayit' then
    raise exception 'Test başladı; artık ayrılırsan kaçırılan gün sayılır.';
  end if;
  delete from public.test_members where test = p_test and uye = auth.uid();
end $$;

-- ---------- Kanıt gönder ----------
create function public.kanit_gonder(p_test uuid, p_dosya text, p_sha256 text, p_phash text,
                                    p_ekran_saati timestamptz default null, p_cevap text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_t public.tests; v_gun int; v_id uuid;
begin
  perform public._bakim_kontrol();
  select * into v_t from public.tests where id = p_test;
  if v_t.durum <> 'suruyor' then raise exception 'Test şu an kanıt kabul etmiyor.'; end if;
  if not exists (select 1 from public.test_members where test = p_test and uye = v_uid and durum = 'aktif') then
    raise exception 'Bu testte aktif testçi değilsin.';
  end if;
  v_gun := current_date - v_t.baslangic + 1;
  if v_gun < 1 or v_gun > 14 then raise exception 'Bugün bu test için kanıt günü değil.'; end if;
  if exists (select 1 from public.proofs where sha256 = p_sha256) then
    raise exception 'Bu görüntü daha önce gönderilmiş.';
  end if;
  insert into public.proofs (test, uye, gun, dosya, sha256, phash, ekran_saati, cevap)
  values (p_test, v_uid, v_gun, p_dosya, p_sha256, p_phash, p_ekran_saati, p_cevap)
  returning id into v_id;
  update public.test_members set kacirilan_ust_uste = 0 where test = p_test and uye = v_uid;
  return v_id;
end $$;

-- ---------- Kanıt kararı (geliştirici / yönetici); onay = +1 hemen ----------
create function public._kanit_onayla(p_proof uuid, p_durum public.kanit_durum)
returns void language plpgsql security definer set search_path = '' as $$
declare v_pr public.proofs;
begin
  update public.proofs set durum = p_durum, karar_at = now()
   where id = p_proof and durum in ('bekliyor', 'itiraz') returning * into v_pr;
  if not found then return; end if;
  update public.test_members set kazanilan = kazanilan + 1 where test = v_pr.test and uye = v_pr.uye;
  perform public._puan_ekle(v_pr.uye, 1, 'Onaylı gün ' || v_pr.gun, v_pr.test);
end $$;

create function public.kanit_karar(p_proof uuid, p_onay boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_sahip uuid; v_rol public.uye_rol;
begin
  select a.sahip into v_sahip from public.proofs p join public.tests t on t.id = p.test
    join public.apps a on a.id = t.app where p.id = p_proof;
  select rol into v_rol from public.profiles where id = v_uid;
  if v_uid is distinct from v_sahip and v_rol is distinct from 'yonetici' then
    raise exception 'Bu kanıta karar veremezsin.';
  end if;
  if p_onay then perform public._kanit_onayla(p_proof, 'onay');
  else update public.proofs set durum = 'red', karar_at = now() where id = p_proof and durum = 'bekliyor';
  end if;
end $$;

-- ---------- Otomatik işler (pg_cron ile çağrılacak) ----------
-- 48 saat bekleyen kanıt otomatik onaylanır
create function public.oto_onay() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id from public.proofs where durum = 'bekliyor' and created_at < now() - interval '48 hours' loop
    perform public._kanit_onayla(r.id, 'oto_onay'); n := n + 1;
  end loop;
  return n;
end $$;

-- Ana sayfa grafiği: her kişi bir kez, en güncel durumuyla sayılır (yalnız toplamlar döner)
create function public.imece_sayac()
returns table (test_ediyor bigint, bekliyor bigint, bitirdi bigint, yedek bigint)
language sql security definer stable set search_path = '' as $$
  select
    count(*) filter (where d = 'aktif'),
    count(*) filter (where d = 'kayitli'),
    count(*) filter (where d = 'bitirdi'),
    count(*) filter (where d = 'yedek')
  from (
    select distinct on (uye) uye, durum::text as d
    from public.test_members
    order by uye, case durum when 'aktif' then 1 when 'kayitli' then 2 when 'yedek' then 3 when 'bitirdi' then 4 else 5 end
  ) s;
$$;

-- İç fonksiyonlar istemciden çağrılamaz
revoke execute on function public._puan_ekle(uuid,int,text,uuid), public._kanit_onayla(uuid,public.kanit_durum),
  public.oto_onay(), public.handle_new_user(), public._bakim_kontrol() from public, anon, authenticated;
revoke execute on function public.uygulama_ekle(text,text,text,text,text), public.teste_katil(uuid),
  public.testten_ayril(uuid), public.kanit_gonder(uuid,text,text,text,timestamptz,text),
  public.kanit_karar(uuid,boolean), public.profil_guncelle(text,text,text,boolean) from public, anon;
grant execute on function public.imece_sayac() to anon, authenticated;
