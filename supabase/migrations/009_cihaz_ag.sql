-- Aynı cihaz / aynı ağ kontrolü — KİMSEYİ ENGELLEMEZ, yalnız yöneticiye bildirir.
-- Ham IP saklanmaz: sha256(gizli tuz + değer). Kayıtlar 30 gün sonra silinir.
create table public.cihaz_izleri (
  uye uuid not null references public.profiles on delete cascade,
  cihaz text not null,            -- tarayıcıdaki rastgele kimliğin özeti
  ag text,                        -- IP özetinin özeti (IPv4 için /24, IPv6 için /64 ağı)
  son timestamptz not null default now(),
  primary key (uye, cihaz)
);
create index cihaz_izleri_cihaz_idx on public.cihaz_izleri (cihaz);
create index cihaz_izleri_ag_idx on public.cihaz_izleri (ag);
alter table public.cihaz_izleri enable row level security;  -- kimse doğrudan okuyamaz

create table public.supheler (
  id bigint generated always as identity primary key,
  tur text not null check (tur in ('ayni_cihaz','ayni_ag','ayni_kanit')),
  uye uuid references public.profiles on delete cascade,
  diger uuid references public.profiles on delete cascade,
  test uuid,
  bakildi boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.supheler enable row level security;
alter table public.system_settings add column tuz text not null default encode(extensions.gen_random_bytes(16), 'hex');

create function public._ozet(p text) returns text language sql stable security definer set search_path = '' as $$
  select encode(extensions.digest((select tuz from public.system_settings where id = 1) || p, 'sha256'), 'hex')
$$;
revoke execute on function public._ozet(text) from public, anon, authenticated;

-- Tarayıcı her açılışta çağırır: cihaz kimliği (localStorage) + IP (istek başlığından, burada özetlenir)
create function public.cihaz_bildir(p_cihaz text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_ip text; v_ag text; v_c text;
begin
  if v_uid is null or p_cihaz is null or length(p_cihaz) < 16 or length(p_cihaz) > 64 then return; end if;
  begin
    v_ip := split_part(coalesce(current_setting('request.headers', true)::json->>'cf-connecting-ip',
                                current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1);
  exception when others then v_ip := ''; end;
  v_ip := trim(coalesce(v_ip, ''));
  if v_ip <> '' then
    -- Ağı kaba tut: mobil operatörlerde çok kişi aynı IP'yi paylaşır, bu yüzden tek başına engel değildir
    v_ag := public._ozet(case when position(':' in v_ip) > 0
                              then array_to_string((string_to_array(v_ip, ':'))[1:4], ':')
                              else array_to_string((string_to_array(v_ip, '.'))[1:3], '.') end);
  end if;
  v_c := public._ozet('c:' || p_cihaz);
  insert into public.cihaz_izleri (uye, cihaz, ag, son) values (v_uid, v_c, v_ag, now())
    on conflict (uye, cihaz) do update set ag = coalesce(excluded.ag, public.cihaz_izleri.ag), son = now();
  -- Aynı cihazı kullanan başka hesap varsa yöneticiye bildir (bir kez)
  insert into public.supheler (tur, uye, diger)
    select 'ayni_cihaz', v_uid, ci.uye from public.cihaz_izleri ci
     where ci.cihaz = v_c and ci.uye <> v_uid
       and not exists (select 1 from public.supheler s where s.tur = 'ayni_cihaz'
                       and ((s.uye = v_uid and s.diger = ci.uye) or (s.uye = ci.uye and s.diger = v_uid)));
end $$;
revoke execute on function public.cihaz_bildir(text) from public, anon;
grant execute on function public.cihaz_bildir(text) to authenticated;

-- Teste katılımda: aynı testte aynı cihaz/ağdan biri (geliştirici dahil) varsa yöneticiye bildir. ENGELLEMEZ.
create function public._katilim_cihaz() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_sahip uuid;
begin
  select a.sahip into v_sahip from public.tests t join public.apps a on a.id = t.app where t.id = new.test;
  insert into public.supheler (tur, uye, diger, test)
    select distinct case when a.cihaz = b.cihaz then 'ayni_cihaz' else 'ayni_ag' end, new.uye, b.uye, new.test
      from public.cihaz_izleri a
      join public.cihaz_izleri b on (b.cihaz = a.cihaz or (a.ag is not null and b.ag = a.ag)) and b.uye <> a.uye
     where a.uye = new.uye and a.son > now() - interval '30 days' and b.son > now() - interval '30 days'
       and (b.uye = v_sahip or b.uye in (select m.uye from public.test_members m where m.test = new.test));
  return new;
end $$;
create trigger test_members_cihaz after insert on public.test_members for each row execute function public._katilim_cihaz();

-- Aynı kanıt (007) da bu listeye yazılsın
create or replace function public._kanit_supheli_mi() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_diger uuid;
begin
  select p.uye into v_diger from public.proofs p
   where p.uye <> new.uye and (p.sha256 = new.sha256 or p.phash = new.phash) and p.created_at > now() - interval '30 days' limit 1;
  if v_diger is not null then
    new.supheli := true;
    update public.proofs set supheli = true
     where uye <> new.uye and (sha256 = new.sha256 or phash = new.phash) and durum = 'bekliyor';
    insert into public.supheler (tur, uye, diger, test) values ('ayni_kanit', new.uye, v_diger, new.test);
  end if;
  return new;
end $$;

-- Yönetici listesi (ad + e-posta görünür; yalnız yonetici)
create function public.supheli_listesi()
returns table (id bigint, tur text, uye_ad text, uye_eposta text, diger_ad text, diger_eposta text, uygulama text, tarih timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where profiles.id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  return query
    select s.id, s.tur, p1.ad, u1.email::text, p2.ad, u2.email::text, a.ad, s.created_at
      from public.supheler s
      left join public.profiles p1 on p1.id = s.uye left join auth.users u1 on u1.id = s.uye
      left join public.profiles p2 on p2.id = s.diger left join auth.users u2 on u2.id = s.diger
      left join public.tests t on t.id = s.test left join public.apps a on a.id = t.app
     where not s.bakildi order by s.created_at desc limit 100;
end $$;
revoke execute on function public.supheli_listesi() from public, anon;
grant execute on function public.supheli_listesi() to authenticated;

create function public.supheli_bakildi(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  update public.supheler set bakildi = true where id = p_id;
end $$;
revoke execute on function public.supheli_bakildi(bigint) from public, anon;
grant execute on function public.supheli_bakildi(bigint) to authenticated;

-- 30 günden eski izleri sil (her gece)
select cron.schedule('imece-cihaz-temizle', '40 21 * * *', $$delete from public.cihaz_izleri where son < now() - interval '30 days'$$);
