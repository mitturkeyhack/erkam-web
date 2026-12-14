-- Sahiplik: 3 yol (gizlilik sayfası / Play Console robot / ekran görüntüsü) + yönetici kuyruğu
alter table public.apps
  add column sahiplik_yontem text check (sahiplik_yontem in ('sayfa','play','gorsel','elle')),
  add column sahiplik_gorsel text,                      -- Storage yolu: kanitlar/<uid>/sahiplik/...
  add column sahiplik_okunan jsonb,                     -- OCR sonucu {kod:bool, paket:bool}
  add column sahiplik_bekliyor boolean not null default false,
  add column sahiplik_tarih timestamptz;

-- Geliştirici ekran görüntüsünü gönderir → kuyruğa düşer (Edge Function OCR ile hemen onaylayabilir)
create function public.sahiplik_gorsel_gonder(p_app uuid, p_dosya text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('sahiplik_gorsel:' || v_uid, 10, 3600);
  if p_dosya is null or split_part(p_dosya, '/', 1) <> v_uid::text then raise exception 'Geçersiz dosya.'; end if;
  update public.apps set sahiplik_gorsel = p_dosya, sahiplik_bekliyor = true, sahiplik_yontem = 'gorsel', sahiplik_tarih = now()
   where id = p_app and sahip = v_uid and not sahiplik_onay;
  if not found then raise exception 'Uygulama bulunamadı.'; end if;
  insert into public.notifications (uye, tur, veri)
    select p.id, 'sahiplik_bekliyor', jsonb_build_object('app', p_app) from public.profiles p where p.rol = 'yonetici';
end $$;
revoke execute on function public.sahiplik_gorsel_gonder(uuid, text) from public, anon;
grant execute on function public.sahiplik_gorsel_gonder(uuid, text) to authenticated;

-- Yönetici kuyruğu
create function public.sahiplik_kuyrugu()
returns table (app uuid, ad text, package_name text, sahiplik_kodu text, gorsel text, okunan jsonb, tarih timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  return query select a.id, a.ad, a.package_name, a.sahiplik_kodu, a.sahiplik_gorsel, a.sahiplik_okunan, a.sahiplik_tarih
    from public.apps a where a.sahiplik_bekliyor and not a.sahiplik_onay order by a.sahiplik_tarih;
end $$;
revoke execute on function public.sahiplik_kuyrugu() from public, anon;
grant execute on function public.sahiplik_kuyrugu() to authenticated;

create function public.sahiplik_karar(p_app uuid, p_onay boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  update public.apps set sahiplik_onay = p_onay, sahiplik_bekliyor = false, sahiplik_yontem = case when p_onay then 'elle' else sahiplik_yontem end
   where id = p_app returning sahip into v_sahip;
  if v_sahip is null then raise exception 'Uygulama bulunamadı.'; end if;
  insert into public.notifications (uye, tur, veri)
    values (v_sahip, case when p_onay then 'sahiplik_onay' else 'sahiplik_red' end, jsonb_build_object('app', p_app));
end $$;
revoke execute on function public.sahiplik_karar(uuid, boolean) from public, anon;
grant execute on function public.sahiplik_karar(uuid, boolean) to authenticated;
