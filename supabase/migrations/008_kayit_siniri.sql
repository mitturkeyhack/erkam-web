-- Deneme turu: kayıt sınırı + sıra (bekleme listesi)
alter table public.system_settings add column kayit_limiti int not null default 20 check (kayit_limiti >= 0); -- 0 = sınırsız
alter table public.profiles add column bekleme boolean not null default false;

-- Yeni profil: sınır doluysa sıraya (yöneticiler hariç)
create function public._kayit_sirasi() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_l int;
begin
  select kayit_limiti into v_l from public.system_settings where id = 1;
  if v_l > 0 and (select count(*) from public.profiles where not bekleme) >= v_l then new.bekleme := true; end if;
  return new;
end $$;
create trigger profiles_kayit_sirasi before insert on public.profiles for each row execute function public._kayit_sirasi();

-- Sıradaki kişi: kendi durumu
create function public.kayit_durumu()
returns table (bekleme boolean, sira int, bekleyen int, limit_ int)
language sql stable security definer set search_path = '' as $$
  select p.bekleme,
         case when p.bekleme then (select count(*)::int from public.profiles q where q.bekleme and q.created_at <= p.created_at) end,
         (select count(*)::int from public.profiles where bekleme),
         (select kayit_limiti from public.system_settings where id = 1)
  from public.profiles p where p.id = auth.uid()
$$;
revoke execute on function public.kayit_durumu() from public, anon;
grant execute on function public.kayit_durumu() to authenticated;

-- Yönetici: sınırı değiştir, açılan yerlere sıradakileri al (kayıt sırasıyla), bildirim bırak
create function public.kayit_limiti_ayarla(p_limit int)
returns table (n_uye int, n_bekleyen int, n_limit int) language plpgsql security definer set search_path = '' as $$
declare v_bos int;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  if p_limit < 0 then raise exception 'Geçersiz sınır.'; end if;
  update public.system_settings set kayit_limiti = p_limit where id = 1;
  v_bos := case when p_limit = 0 then 1000000 else p_limit - (select count(*) from public.profiles where not bekleme) end;
  if v_bos > 0 then
    with al as (select id from public.profiles where bekleme order by created_at limit v_bos),
         up as (update public.profiles p set bekleme = false from al where p.id = al.id returning p.id)
    insert into public.notifications (uye, tur, veri) select id, 'kayit_acildi', '{}'::jsonb from up;  -- e-postası sonra (Edge Function)
  end if;
  return query select (select count(*)::int from public.profiles where not bekleme),
                      (select count(*)::int from public.profiles where bekleme), p_limit;
end $$;
revoke execute on function public.kayit_limiti_ayarla(int) from public, anon;
grant execute on function public.kayit_limiti_ayarla(int) to authenticated;

create function public.kayit_ozet()
returns table (n_uye int, n_bekleyen int, n_limit int) language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and rol = 'yonetici') then raise exception 'Yetkin yok.'; end if;
  return query select (select count(*)::int from public.profiles where not bekleme),
                      (select count(*)::int from public.profiles where bekleme),
                      (select kayit_limiti from public.system_settings where id = 1);
end $$;
revoke execute on function public.kayit_ozet() from public, anon;
grant execute on function public.kayit_ozet() to authenticated;

-- Sıradakiler teste katılamaz, uygulama ekleyemez
create or replace function public._katilim_sinirlari() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_p public.profiles;
begin
  select * into v_p from public.profiles where id = new.uye;
  if v_p.bekleme then raise exception 'Deneme turu dolu; sıran gelince katılabilirsin.'; end if;
  if v_p.guven < 50 then raise exception 'Güven puanın düşük olduğu için şimdilik yeni teste katılamazsın.'; end if;
  if v_p.created_at > now() - interval '7 days'
     and (select count(*) from public.test_members where uye = new.uye) >= 2 then
    raise exception 'Yeni hesaplar ilk 7 gün en fazla 2 teste katılabilir.';
  end if;
  return new;
end $$;

create function public._uygulama_bekleme() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select bekleme from public.profiles where id = new.sahip) then raise exception 'Deneme turu dolu; sıran gelince uygulama ekleyebilirsin.'; end if;
  return new;
end $$;
create trigger apps_bekleme before insert on public.apps for each row execute function public._uygulama_bekleme();
