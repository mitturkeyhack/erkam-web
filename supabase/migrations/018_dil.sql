-- E-posta dili: bilinmiyorsa İngilizce. İlk girişte tarayıcı dili (ya da sitede seçilen TR/EN) profile yazılır.
alter table public.profiles alter column dil set default 'en';
alter table public.profiles add column dil_secildi boolean not null default false;
update public.profiles set dil_secildi = true;  -- mevcut hesaplar (Türkçe) olduğu gibi kalır
create function public.profil_dil(p_dil text) returns void language sql security definer set search_path = '' as $$
  update public.profiles set dil = case when p_dil = 'tr' then 'tr' else 'en' end, dil_secildi = true where id = auth.uid() $$;
revoke execute on function public.profil_dil(text) from public, anon;
grant execute on function public.profil_dil(text) to authenticated;
