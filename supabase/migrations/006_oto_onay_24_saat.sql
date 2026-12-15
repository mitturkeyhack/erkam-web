-- Kanıt otomatik onayı 48 saatten 24 saate indi (kullanıcı kararı 2026-12-14)
create or replace function public.oto_onay() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id from public.proofs where durum = 'bekliyor' and created_at < now() - interval '24 hours' loop
    perform public._kanit_onayla(r.id, 'oto_onay'); n := n + 1;
  end loop;
  return n;
end $$;
