-- 1 GB Storage kotası ve otomatik temizlik:
-- 1) 'vitrin' kovası sert sınır: 150 KB (153600 B), yalnız image/webp, image/png, image/jpeg.
-- 2) Boş kalan eski 'simgeler' kovasını ve politikalarını temizle.
-- 3) tests.bitti_at zaman damgası + tetikleyici (bitti/kapandi/iptal geçişinde otomatik dolar).
-- 4) gunluk_rapor (service_role) için vitrin_boyutu() ve vitrin_temizlik_adaylari() (7 gün örnekler, 30 gün simge).

update storage.buckets
set public = true,
    file_size_limit = 153600,
    allowed_mime_types = array['image/webp', 'image/png', 'image/jpeg']
where id = 'vitrin';

drop policy if exists "simgeler oku: herkese açık" on storage.objects;
drop policy if exists "simgeler yükle: kendi klasörüm" on storage.objects;
drop policy if exists "simgeler güncelle: kendi klasörüm" on storage.objects;
drop policy if exists "simgeler sil: kendi klasörüm" on storage.objects;

alter table public.tests
  add column if not exists bitti_at timestamptz;

create or replace function public._tests_bitti_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.durum in ('bitti', 'kapandi', 'iptal') and old.durum is distinct from new.durum then
    new.bitti_at := coalesce(new.bitti_at, now());
  end if;
  return new;
end $$;

drop trigger if exists trg_tests_bitti_at on public.tests;
create trigger trg_tests_bitti_at
  before update of durum on public.tests
  for each row execute function public._tests_bitti_at();

update public.tests
set bitti_at = coalesce((baslangic + 14)::timestamptz, durdu_at, created_at)
where durum in ('bitti', 'kapandi', 'iptal')
  and bitti_at is null;

-- Yalnız sunucu (service_role): vitrin kovası toplam boyutu (bayt)
create or replace function public.vitrin_boyutu() returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((metadata->>'size')::bigint), 0)
  from storage.objects
  where bucket_id = 'vitrin'
$$;
revoke execute on function public.vitrin_boyutu() from public, anon, authenticated;
grant execute on function public.vitrin_boyutu() to service_role;

-- Yalnız sunucu (service_role): bitti/kapandi testler için 7 gün sonra ornek_gorseller, 30 gün sonra simge adayları
create or replace function public.vitrin_temizlik_adaylari()
returns table (app uuid, ornekler text[], simge text)
language sql stable security definer set search_path = '' as $$
  with son_test as (
    select
      t.app,
      max(coalesce(t.bitti_at, (t.baslangic + 14)::timestamptz, t.durdu_at, t.created_at)) as son_bitis
    from public.tests t
    where t.durum in ('bitti', 'kapandi')
    group by t.app
  )
  select
    a.id as app,
    case
      when st.son_bitis <= now() - interval '7 days'
       and coalesce(array_length(a.ornek_gorseller, 1), 0) > 0
      then a.ornek_gorseller
      else null
    end as ornekler,
    case
      when st.son_bitis <= now() - interval '30 days'
       and a.simge is not null
      then a.simge
      else null
    end as simge
  from public.apps a
  join son_test st on st.app = a.id
  where not exists (
    select 1 from public.tests t2
    where t2.app = a.id and t2.durum in ('kayit', 'suruyor', 'durdu')
  )
  and (
    (st.son_bitis <= now() - interval '7 days' and coalesce(array_length(a.ornek_gorseller, 1), 0) > 0)
    or (st.son_bitis <= now() - interval '30 days' and a.simge is not null)
  )
$$;
revoke execute on function public.vitrin_temizlik_adaylari() from public, anon, authenticated;
grant execute on function public.vitrin_temizlik_adaylari() to service_role;
