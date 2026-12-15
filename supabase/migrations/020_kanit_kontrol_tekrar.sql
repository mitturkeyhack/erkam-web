-- Gemini geçici hatası (503) / pg_net zaman aşımında kanıt kontrolünü 5 dk'da bir yeniden dener (en fazla 6 kez)
alter table public.proofs add column if not exists ai_deneme int not null default 0;
-- fonksiyon _kanit_kontrol_tekrar() + pg_cron 'imece-kanit-tekrar' */5 (021'de son hâli)
