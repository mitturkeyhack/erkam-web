-- Yönetim paneli: yönetici şifresi + güvenli cihaz. Kontrol sunucuda: tüm yönetici işlemleri,
-- o oturumun (JWT session_id) şifreyle ya da güvenli cihaz anahtarıyla açılmış olmasını ister.
create table public.yonetici_sifre (uye uuid primary key references public.profiles on delete cascade, ozet text not null, created_at timestamptz not null default now());
create table public.yonetici_cihazlar (
  id bigint generated always as identity primary key,
  uye uuid not null references public.profiles on delete cascade,
  anahtar_ozet text not null unique, ad text, son timestamptz not null default now(), created_at timestamptz not null default now());
create table public.yonetici_oturumlar (session_id uuid primary key, uye uuid not null references public.profiles on delete cascade,
  cihaz bigint references public.yonetici_cihazlar on delete cascade, created_at timestamptz not null default now());
alter table public.yonetici_sifre enable row level security;
alter table public.yonetici_cihazlar enable row level security;
alter table public.yonetici_oturumlar enable row level security;

create function public._oturum() returns uuid language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'session_id', '')::uuid $$;

create function public._yonetici_oturum() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.rol = 'yonetici')
     and exists (select 1 from public.yonetici_oturumlar o where o.session_id = public._oturum() and o.uye = auth.uid()) $$;

create function public._yonetici_cihaz_ac(p_ad text) returns text language plpgsql security definer set search_path = '' as $$
declare v_t text := encode(extensions.gen_random_bytes(32), 'hex'); v_id bigint;
begin
  insert into public.yonetici_cihazlar (uye, anahtar_ozet, ad) values (auth.uid(), encode(extensions.digest(v_t, 'sha256'), 'hex'), left(p_ad, 120)) returning id into v_id;
  insert into public.yonetici_oturumlar (session_id, uye, cihaz) values (public._oturum(), auth.uid(), v_id) on conflict (session_id) do nothing;
  return v_t;
end $$;

create function public.yonetici_durum() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'yonetici', exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici'),
    'sifre_var', exists (select 1 from public.yonetici_sifre where uye = auth.uid()),
    'oturum', public._yonetici_oturum()) $$;

create function public.yonetici_sifre_olustur(p_sifre text, p_ad text) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  if public._oturum() is null then raise exception 'Oturum bulunamadı, yeniden giriş yap.'; end if;
  if exists (select 1 from public.yonetici_sifre where uye = auth.uid()) then raise exception 'Şifre zaten var.'; end if;
  if length(coalesce(p_sifre, '')) < 10 then raise exception 'Şifre en az 10 karakter olmalı.'; end if;
  insert into public.yonetici_sifre (uye, ozet) values (auth.uid(), extensions.crypt(p_sifre, extensions.gen_salt('bf', 10)));
  return public._yonetici_cihaz_ac(p_ad);
end $$;

create function public.yonetici_giris(p_sifre text, p_ad text) returns text language plpgsql security definer set search_path = '' as $$
declare v_oz text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  if public._oturum() is null then raise exception 'Oturum bulunamadı, yeniden giriş yap.'; end if;
  perform public._hiz_siniri('ysifre:' || auth.uid()::text, 5, 900);
  select ozet into v_oz from public.yonetici_sifre where uye = auth.uid();
  if v_oz is null or extensions.crypt(coalesce(p_sifre, ''), v_oz) <> v_oz then raise exception 'Şifre yanlış.'; end if;
  return public._yonetici_cihaz_ac(p_ad);
end $$;

create function public.yonetici_cihaz(p_anahtar text) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if public._oturum() is null or p_anahtar is null then return false; end if;
  perform public._hiz_siniri('ycihaz:' || auth.uid()::text, 20, 900);
  select id into v_id from public.yonetici_cihazlar
   where uye = auth.uid() and anahtar_ozet = encode(extensions.digest(p_anahtar, 'sha256'), 'hex');
  if v_id is null or not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then return false; end if;
  update public.yonetici_cihazlar set son = now() where id = v_id;
  insert into public.yonetici_oturumlar (session_id, uye, cihaz) values (public._oturum(), auth.uid(), v_id) on conflict (session_id) do nothing;
  return true;
end $$;

create function public.yonetici_cihaz_listesi() returns table (id bigint, ad text, son timestamptz, created_at timestamptz, bu boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._yonetici_oturum() then raise exception 'Yetkin yok.'; end if;
  return query select c.id, c.ad, c.son, c.created_at,
    exists (select 1 from public.yonetici_oturumlar o where o.session_id = public._oturum() and o.cihaz = c.id)
    from public.yonetici_cihazlar c where c.uye = auth.uid() order by c.son desc;
end $$;

create function public.yonetici_cihaz_sil(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public._yonetici_oturum() then raise exception 'Yetkin yok.'; end if;
  delete from public.yonetici_cihazlar where id = p_id and uye = auth.uid();
end $$;

revoke execute on function public._yonetici_cihaz_ac(text) from public, anon, authenticated;
revoke execute on function public.yonetici_durum(), public.yonetici_sifre_olustur(text, text), public.yonetici_giris(text, text),
  public.yonetici_cihaz(text), public.yonetici_cihaz_listesi(), public.yonetici_cihaz_sil(bigint) from public, anon;
grant execute on function public.yonetici_durum(), public.yonetici_sifre_olustur(text, text), public.yonetici_giris(text, text),
  public.yonetici_cihaz(text), public.yonetici_cihaz_listesi(), public.yonetici_cihaz_sil(bigint) to authenticated;

-- Eski 30 günlük oturum kayıtlarını sil
select cron.schedule('yonetici-oturum-temizle', '15 3 * * *', $$delete from public.yonetici_oturumlar where created_at < now() - interval '30 days'$$);

-- Mevcut yönetici fonksiyonları: rol kontrolüne oturum şartı ekle
do $do$
declare r record; d text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('sahiplik_kuyrugu','sahiplik_karar','kayit_limiti_ayarla','kayit_ozet','supheli_bakildi','supheli_listesi','hata_listesi','hata_temizle','kanit_karar')
  loop
    d := pg_get_functiondef(r.oid);
    d := replace(d, 'and rol = ''yonetici'') then raise exception', 'and rol = ''yonetici'') or not public._yonetici_oturum() then raise exception');
    d := replace(d, 'v_rol is distinct from ''yonetici'' then', 'not (v_rol is not distinct from ''yonetici'' and public._yonetici_oturum()) then');
    execute d;
  end loop;
end $do$;

-- 015b: Storage'da yönetici okuması da oturum şartına bağlandı
drop policy "kanıt oku: kendim ya da geliştirici" on storage.objects;
create policy "kanıt oku: kendim ya da geliştirici" on storage.objects for select to authenticated
  using (bucket_id = 'kanitlar' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.proofs pr join public.tests t on t.id = pr.test join public.apps a on a.id = t.app
               where pr.dosya = name and a.sahip = (select auth.uid()))
    or (select public._yonetici_oturum())));
