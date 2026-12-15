-- Reddedilen kanıttan sonra aynı gün yeni kanıt yüklenebilir
alter table public.proofs drop constraint if exists proofs_test_uye_gun_key;
create unique index if not exists proofs_test_uye_gun_aktif on public.proofs (test, uye, gun) where durum <> 'red';
-- gunluk_isler: reddedilen kanıt "yüklendi" sayılmaz (p.durum <> 'red') — fonksiyon tanımı DB'de güncellendi
