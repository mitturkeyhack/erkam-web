-- ESKİ TASLAK. Geçerli şema: supabase/migrations/001_imece_cekirdek.sql (Supabase erkam-web projesine uygulandı 2026-12-14).
-- Puan modeli "Önce aç, testle öde": ilk uygulama puansız açılır, test başlayınca geliştiricinin puanı
-- 225 düşer (borç, en fazla -225). Testçi her onaylı gün +1 emanet, bitince 15 (+1 bonus dahil) öder.
-- Borç kapanmadan (puan < 0) yeni test açılamaz. 15 kayıt dolunca 14 gün başlar; 10 günde dolmazsa iptal edilebilir.
-- 3 gün üst üste kaçıran çıkar, emanet yanar, yedek girer.

create table system_settings (       -- bakım anahtarı: kod değiştirmeden durdur/aç
  id int primary key default 1 check (id = 1),
  kayit_acik boolean not null default true,
  bakim_modu boolean not null default false
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  ad text not null,
  dil text not null default 'tr' check (dil in ('tr','en')),
  saat_dilimi text not null default 'Europe/Istanbul',
  puan int not null default 0 check (puan >= -225),
  google_group_onay boolean not null default false,
  guven numeric not null default 100,
  kidemli boolean not null default false,
  yonetici boolean not null default false,
  hatirlatma boolean not null default true,
  silme_tarihi timestamptz,            -- 7 günlük vazgeçme süresi
  created_at timestamptz not null default now()
);

create table apps (
  id uuid primary key default gen_random_uuid(),
  sahip uuid not null references profiles on delete cascade,
  ad text not null,
  package_name text not null unique check (package_name ~ '^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$'),
  play_link text not null check (play_link like 'https://play.google.com/store/apps/details?id=%'),
  opt_in_link text not null check (opt_in_link like 'https://play.google.com/apps/testing/%'),
  sahiplik_kodu text not null,          -- ERKAM-XXXX, Play açıklamasında aranır
  sahiplik_onay boolean not null default false,
  gunluk_soru text,
  created_at timestamptz not null default now()
);

create type test_durum as enum ('kayit', 'suruyor', 'durdu', 'bitti', 'kapandi');

create table tests (
  id uuid primary key default gen_random_uuid(),
  app uuid not null references apps on delete cascade,
  durum test_durum not null default 'kayit',
  kilitli_puan int not null default 225,
  baslangic date,                      -- 15 kişi dolunca
  kayit_son timestamptz not null default now() + interval '10 days',
  durdu_at timestamptz,                -- uygulama Play'den kalkınca; 7 günde düzelmezse kapanır
  created_at timestamptz not null default now()
);

create type uye_durum as enum ('kayitli', 'yedek', 'aktif', 'cikti', 'bitirdi');

create table test_members (
  test uuid references tests on delete cascade,
  uye uuid references profiles on delete cascade,
  durum uye_durum not null default 'kayitli',
  emanet int not null default 0,
  kacirilan_ust_uste int not null default 0,
  geri_bildirim_tamam boolean not null default false,
  primary key (test, uye)
);

create type kanit_durum as enum ('bekliyor', 'onay', 'red', 'oto_onay', 'itiraz');

create table proofs (
  id uuid primary key default gen_random_uuid(),
  test uuid not null, uye uuid not null,
  gun int not null check (gun between 1 and 14),
  dosya text,                          -- storage yolu (WebP, EXIF yok); onaylanınca silinir ve null olur
  sha256 text not null,
  phash text not null,                 -- kırpılmış eski görseli yakalamak için görsel benzerlik izi
  ekran_saati timestamptz,
  cevap text,
  durum kanit_durum not null default 'bekliyor',
  created_at timestamptz not null default now(),
  unique (test, uye, gun),
  foreign key (test, uye) references test_members on delete cascade
);

create table appeals (
  proof uuid primary key references proofs on delete cascade,
  oylar jsonb not null default '[]',   -- 3 kıdemli üye, 48 saat
  sonuc boolean,
  created_at timestamptz not null default now()
);

create table puan_hareketleri (       -- her puan değişikliği burada iz bırakır (Hesap Defteri)
  id bigint generated always as identity primary key,
  uye uuid not null references profiles on delete cascade,
  miktar int not null,
  neden text not null,
  test uuid references tests,
  created_at timestamptz not null default now()
);

-- Ana sayfa grafiği: her kişi bir kez, en güncel durumuna göre sayılır
create view imece_sayac as
select
  count(*) filter (where d = 'aktif')   as test_ediyor,
  count(*) filter (where d = 'kayitli') as bekliyor,
  count(*) filter (where d = 'bitirdi') as bitirdi,
  count(*) filter (where d = 'yedek')   as yedek
from (
  select distinct on (uye) uye, durum::text as d
  from test_members
  order by uye, case durum when 'aktif' then 1 when 'kayitli' then 2 when 'yedek' then 3 when 'bitirdi' then 4 else 5 end
) s;

-- RLS: herkes yalnız kendi satırlarını görür; puan/emanet/durum değişiklikleri SADECE sunucu fonksiyonlarıyla (security definer).
alter table profiles enable row level security;
alter table apps enable row level security;
alter table tests enable row level security;
alter table test_members enable row level security;
alter table proofs enable row level security;
alter table appeals enable row level security;
alter table puan_hareketleri enable row level security;

create policy "kendi profilim" on profiles for select using (auth.uid() = id);
create policy "uygulamalar herkese açık" on apps for select using (true);
create policy "testler herkese açık" on tests for select using (true);
create policy "kendi üyeliklerim" on test_members for select using (auth.uid() = uye);
create policy "kendi kanıtım / geliştiricisiyim" on proofs for select using (
  auth.uid() = uye or auth.uid() = (select a.sahip from tests t join apps a on a.id = t.app where t.id = proofs.test));
create policy "kendi hareketlerim" on puan_hareketleri for select using (auth.uid() = uye);
