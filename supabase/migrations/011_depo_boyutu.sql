-- Depolama kullanımı (yalnız sunucu / günlük rapor)
create function public.depo_boyutu() returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects
$$;
revoke execute on function public.depo_boyutu() from public, anon, authenticated;
