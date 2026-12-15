-- Geliştiricinin yüklediği uygulama içi örnek ekran görüntüleri; testçi kanıtı bunlarla karşılaştırılır.
alter table public.apps add column ornek_gorseller text[] not null default '{}';

create function public.ornek_gorsel_ekle(p_app uuid, p_dosyalar text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare d text;
begin
  perform public._hiz_siniri('ornek:' || auth.uid()::text, 10, 60);
  if not exists (select 1 from public.apps where id = p_app and sahip = auth.uid()) then raise exception 'Uygulama bulunamadı.'; end if;
  if coalesce(array_length(p_dosyalar, 1), 0) > 4 then raise exception 'En fazla 4 görsel.'; end if;
  foreach d in array p_dosyalar loop
    if d not like auth.uid()::text || '/ornek/%' then raise exception 'Geçersiz dosya.'; end if;
  end loop;
  update public.apps set ornek_gorseller = p_dosyalar where id = p_app;
end $$;
revoke execute on function public.ornek_gorsel_ekle(uuid, text[]) from public, anon;
grant execute on function public.ornek_gorsel_ekle(uuid, text[]) to authenticated;

drop function public.kanit_bilgi(uuid);
create function public.kanit_bilgi(p_proof uuid)
returns table (dosya text, gun int, gun_tarihi date, uygulama text, paket text, yuklenme timestamptz, durum text, ornekler text[])
language sql stable security definer set search_path = '' as $$
  select pr.dosya, pr.gun, t.baslangic + (pr.gun - 1), a.ad, a.package_name, pr.created_at, pr.durum::text, a.ornek_gorseller
    from public.proofs pr join public.tests t on t.id = pr.test join public.apps a on a.id = t.app where pr.id = p_proof;
$$;
revoke execute on function public.kanit_bilgi(uuid) from public, anon, authenticated;
grant execute on function public.kanit_bilgi(uuid) to service_role;
