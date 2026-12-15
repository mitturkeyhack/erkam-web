-- İtiraz + kıdemli oylaması (tasarım ImeceItiraz.dc.html, onaylı 2026-12-15).
-- Testçi reddedilen kanıta itiraz eder (testte en fazla 2). 3 kıdemli oy verir; 2 aynı oy karar. 48 saatte karar çıkmazsa yönetici karar verir.
-- Kıdemliler: test bitiren + güven >= 80 olan üyeler kendiliğinden kıdemli olur. Kendi uygulaması/kendi testi oylamasına giremez. Adlar gizli.
create table public.itirazlar (
  id uuid primary key default gen_random_uuid(),
  proof uuid not null unique references public.proofs on delete cascade,
  uye uuid not null references public.profiles on delete cascade,
  test uuid not null references public.tests on delete cascade,
  aciklama text not null check (length(aciklama) between 5 and 500),
  ek_dosya text,
  durum text not null default 'oylaniyor' check (durum in ('oylaniyor','yonetici','hakli','haksiz')),
  created_at timestamptz not null default now(), karar_at timestamptz);
create table public.itiraz_oylari (
  itiraz uuid not null references public.itirazlar on delete cascade,
  kidemli uuid not null references public.profiles on delete cascade,
  hakli boolean not null, created_at timestamptz not null default now(),
  primary key (itiraz, kidemli));
alter table public.itirazlar enable row level security;
alter table public.itiraz_oylari enable row level security;

create function public._itiraz_sonuclandir(p_itiraz uuid, p_hakli boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v public.itirazlar;
begin
  update public.itirazlar set durum = case when p_hakli then 'hakli' else 'haksiz' end, karar_at = now()
   where id = p_itiraz and durum in ('oylaniyor','yonetici') returning * into v;
  if not found then return; end if;
  if p_hakli then perform public._kanit_onayla(v.proof, 'onay');
  else update public.proofs set durum = 'red', karar_at = now() where id = v.proof and durum = 'itiraz'; end if;
  -- Çoğunlukla aynı oyu verenin güveni +2, aykırı oy verenin -1
  update public.profiles p set guven = least(100, greatest(0, p.guven + case when o.hakli = p_hakli then 2 else -1 end))
    from public.itiraz_oylari o where o.itiraz = p_itiraz and o.kidemli = p.id;
  insert into public.notifications (uye, tur, veri) values (v.uye, 'itiraz_sonuc', jsonb_build_object('itiraz', v.id, 'hakli', p_hakli));
end $$;
revoke execute on function public._itiraz_sonuclandir(uuid, boolean) from public, anon, authenticated;

create function public.itiraz_et(p_proof uuid, p_aciklama text, p_ek text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_pr public.proofs; v_id uuid;
begin
  perform public._hiz_siniri('itiraz:' || auth.uid()::text, 5, 3600);
  select * into v_pr from public.proofs where id = p_proof and uye = auth.uid() for update;
  if not found then raise exception 'Kanıt bulunamadı.'; end if;
  if v_pr.durum <> 'red' then raise exception 'Yalnız onaylanmayan kanıta itiraz edebilirsin.'; end if;
  if v_pr.karar_at < now() - interval '72 hours' then raise exception 'İtiraz süresi (3 gün) doldu.'; end if;
  if (select count(*) from public.itirazlar where uye = auth.uid() and test = v_pr.test) >= 2 then raise exception 'Bu testte 2 itiraz hakkını kullandın.'; end if;
  if p_ek is not null and p_ek not like auth.uid()::text || '/%' then raise exception 'Geçersiz dosya.'; end if;
  insert into public.itirazlar (proof, uye, test, aciklama, ek_dosya) values (p_proof, auth.uid(), v_pr.test, trim(p_aciklama), p_ek) returning id into v_id;
  update public.proofs set durum = 'itiraz' where id = p_proof;
  return v_id;
end $$;

create function public.itirazlarim() returns table (id uuid, proof uuid, test uuid, gun int, uygulama text, durum text, oy int, hakli int, kalan_saat int)
language sql stable security definer set search_path = '' as $$
  select i.id, i.proof, i.test, pr.gun, a.ad, i.durum,
    (select count(*)::int from public.itiraz_oylari o where o.itiraz = i.id),
    (select count(*)::int from public.itiraz_oylari o where o.itiraz = i.id and o.hakli),
    greatest(0, 48 - floor(extract(epoch from now() - i.created_at) / 3600))::int
  from public.itirazlar i join public.proofs pr on pr.id = i.proof join public.tests t on t.id = i.test join public.apps a on a.id = t.app
  where i.uye = auth.uid() order by i.created_at desc $$;

create function public._kidemli_mi() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol = 'kidemli') $$;

-- Oylanabilir itirazlar: kendi itirazı, kendi uygulaması ve aynı testte olduğu itirazlar hariç; oy vermediği
create function public.itiraz_kuyrugu() returns table (id uuid, uygulama text, gun int, ret text, aciklama text, dosya text, ek_dosya text, ornek text, kalan_saat int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._kidemli_mi() then raise exception 'Bu bölüm kıdemli üyeler için.'; end if;
  return query select i.id, a.ad, pr.gun, coalesce(pr.ai_sonuc ->> 'aciklama', ''), i.aciklama, pr.dosya, i.ek_dosya, a.ornek_gorseller[1],
    greatest(0, 48 - floor(extract(epoch from now() - i.created_at) / 3600))::int
  from public.itirazlar i join public.proofs pr on pr.id = i.proof join public.tests t on t.id = i.test join public.apps a on a.id = t.app
  where i.durum = 'oylaniyor' and i.uye <> auth.uid() and a.sahip <> auth.uid()
    and not exists (select 1 from public.test_members m where m.test = i.test and m.uye = auth.uid())
    and not exists (select 1 from public.itiraz_oylari o where o.itiraz = i.id and o.kidemli = auth.uid())
  order by i.created_at limit 20;
end $$;

create function public.kidemli_ozet() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'kidemli', public._kidemli_mi(),
    'oy', (select count(*) from public.itiraz_oylari where kidemli = auth.uid()),
    'uyum', (select round(100.0 * count(*) filter (where (o.hakli and i.durum = 'hakli') or (not o.hakli and i.durum = 'haksiz')) / nullif(count(*) filter (where i.durum in ('hakli','haksiz')), 0))
             from public.itiraz_oylari o join public.itirazlar i on i.id = o.itiraz where o.kidemli = auth.uid()),
    'guven', (select guven from public.profiles where id = auth.uid())) $$;

create function public.itiraz_oy(p_itiraz uuid, p_hakli boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_h int; v_r int;
begin
  perform public._hiz_siniri('itirazoy:' || auth.uid()::text, 30, 60);
  if not exists (select 1 from public.itiraz_kuyrugu() q where q.id = p_itiraz) then raise exception 'Bu itiraza oy veremezsin.'; end if;
  insert into public.itiraz_oylari (itiraz, kidemli, hakli) values (p_itiraz, auth.uid(), p_hakli);
  select count(*) filter (where hakli), count(*) filter (where not hakli) into v_h, v_r from public.itiraz_oylari where itiraz = p_itiraz;
  if v_h >= 2 then perform public._itiraz_sonuclandir(p_itiraz, true);
  elsif v_r >= 2 then perform public._itiraz_sonuclandir(p_itiraz, false); end if;
end $$;

-- Yönetici: süresi dolan ya da kıdemli olmayan itirazlar
create function public.itiraz_yonetici_listesi() returns table (id uuid, uygulama text, gun int, ret text, aciklama text, dosya text, ek_dosya text, ornek text, oy int, hakli int, durum text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._yonetici_oturum() then raise exception 'Yetkin yok.'; end if;
  return query select i.id, a.ad, pr.gun, coalesce(pr.ai_sonuc ->> 'aciklama', ''), i.aciklama, pr.dosya, i.ek_dosya, a.ornek_gorseller[1],
    (select count(*)::int from public.itiraz_oylari o where o.itiraz = i.id), (select count(*)::int from public.itiraz_oylari o where o.itiraz = i.id and o.hakli), i.durum
  from public.itirazlar i join public.proofs pr on pr.id = i.proof join public.tests t on t.id = i.test join public.apps a on a.id = t.app
  where i.durum in ('oylaniyor','yonetici') order by (i.durum = 'yonetici') desc, i.created_at;
end $$;
create function public.itiraz_karar(p_itiraz uuid, p_hakli boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public._yonetici_oturum() then raise exception 'Yetkin yok.'; end if;
  perform public._itiraz_sonuclandir(p_itiraz, p_hakli);
end $$;

revoke execute on function public.itiraz_et(uuid, text, text), public.itirazlarim(), public._kidemli_mi(), public.itiraz_kuyrugu(), public.kidemli_ozet(),
  public.itiraz_oy(uuid, boolean), public.itiraz_yonetici_listesi(), public.itiraz_karar(uuid, boolean) from public, anon;
grant execute on function public.itiraz_et(uuid, text, text), public.itirazlarim(), public._kidemli_mi(), public.itiraz_kuyrugu(), public.kidemli_ozet(),
  public.itiraz_oy(uuid, boolean), public.itiraz_yonetici_listesi(), public.itiraz_karar(uuid, boolean) to authenticated;

-- 48 saat dolunca yöneticiye
select cron.schedule('imece-itiraz-sure', '7 * * * *', $$update public.itirazlar set durum = 'yonetici' where durum = 'oylaniyor' and created_at < now() - interval '48 hours'$$);

-- Kıdemliye terfi: test bitiren ve güveni 80+ üye
create function public._kidemli_terfi() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.durum = 'bitirdi' and old.durum is distinct from 'bitirdi' then
    update public.profiles set rol = 'kidemli' where id = new.uye and rol = 'uye' and guven >= 80;
  end if;
  return new;
end $$;
create trigger kidemli_terfi after update of durum on public.test_members for each row execute function public._kidemli_terfi();

-- Storage: kıdemli, oylayabildiği itirazın kanıtını, ekini ve uygulamanın ilk örnek ekranını görebilir (hata atmayan kontrol)
create function public._itiraz_gorsel(p_ad text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol = 'kidemli') and exists (
    select 1 from public.itirazlar i join public.proofs pr on pr.id = i.proof join public.tests t on t.id = i.test join public.apps a on a.id = t.app
    where i.durum = 'oylaniyor' and i.uye <> auth.uid() and a.sahip <> auth.uid()
      and not exists (select 1 from public.test_members m where m.test = i.test and m.uye = auth.uid())
      and (pr.dosya = p_ad or i.ek_dosya = p_ad or a.ornek_gorseller[1] = p_ad))
  or ((select public._yonetici_oturum()) and exists (select 1 from public.apps a where p_ad = any (a.ornek_gorseller))) $$;
create policy "itiraz görselleri" on storage.objects for select to authenticated using (bucket_id = 'kanitlar' and public._itiraz_gorsel(name));
