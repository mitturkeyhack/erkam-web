-- Bağlı olmayan Telegram kullanıcılarının seçtiği dili kalıcı saklamak için (yalnız sunucu erişir).
create table if not exists public.telegram_dil (
  tg_id bigint primary key,
  dil text not null check (dil in ('tr', 'en')),
  updated_at timestamptz not null default now()
);
alter table public.telegram_dil enable row level security;
