-- Sahiplik kontrolü: gizlilik sayfası bağlantısı + vitrine yalnız sahipliği onaylı uygulamalar çıkar.
alter table public.apps add column gizlilik_link text check (gizlilik_link is null or gizlilik_link like 'https://%');

drop function public.uygulama_ekle(text, text, text, text, text);
create function public.uygulama_ekle(p_ad text, p_package text, p_opt_in_link text, p_gizlilik_link text, p_gunluk_soru text default null)
returns table (test uuid, app uuid, kod text) language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_p public.profiles; v_app uuid; v_test uuid; v_kod text;
begin
  perform public._bakim_kontrol();
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  perform public._hiz_siniri('uygulama_ekle:' || v_uid, 5, 3600);
  select * into v_p from public.profiles where id = v_uid for update;
  if not v_p.test_acabilir then raise exception 'Daha önce bir testi bıraktığın için yeni test açamazsın.'; end if;
  if v_p.puan < 0 then raise exception 'Borcun kapanmadan yeni uygulama açamazsın (bakiye: %).', v_p.puan; end if;
  -- Sahipliği onaylanmamış eski taslak varsa onu sil (yeniden deneme)
  delete from public.apps a where a.sahip = v_uid and not a.sahiplik_onay;
  if exists (select 1 from public.tests t join public.apps a on a.id = t.app
             where a.sahip = v_uid and t.durum in ('kayit','suruyor','durdu')) then
    raise exception 'Süren bir testin varken yeni uygulama açamazsın.';
  end if;
  v_kod := 'ERKAM-' || upper(substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 4));
  insert into public.apps (sahip, ad, package_name, play_link, opt_in_link, gizlilik_link, sahiplik_kodu, gunluk_soru)
  values (v_uid, trim(p_ad), p_package, 'https://play.google.com/store/apps/details?id=' || p_package, p_opt_in_link,
          p_gizlilik_link, v_kod, nullif(trim(coalesce(p_gunluk_soru, '')), ''))
  returning id into v_app;
  insert into public.tests (app) values (v_app) returning id into v_test;
  return query select v_test, v_app, v_kod;
end $$;
revoke execute on function public.uygulama_ekle(text,text,text,text,text) from public, anon;
grant execute on function public.uygulama_ekle(text,text,text,text,text) to authenticated;

-- Vitrin: sahipliği onaylı uygulamalar
create or replace function public.imece_vitrin()
returns table (test uuid, app uuid, ad text, play_link text, gunluk_soru text, durum public.test_durum,
               baslangic date, kayit_son timestamptz, kisi int, gelistirici text)
language sql stable security definer set search_path = '' as $$
  select t.id, a.id, a.ad, a.play_link, a.gunluk_soru, t.durum, t.baslangic, t.kayit_son,
         (select count(*)::int from public.test_members m where m.test = t.id and m.durum in ('kayitli','yedek','aktif','bitirdi')),
         split_part(p.ad, ' ', 1) || coalesce(' ' || left(nullif(split_part(p.ad, ' ', 2), ''), 1) || '.', '')
  from public.tests t join public.apps a on a.id = t.app join public.profiles p on p.id = a.sahip
  where t.durum in ('kayit','suruyor') and a.sahiplik_onay
  order by t.created_at desc limit 200
$$;

-- Sahiplik onaylanmamış uygulamanın testine katılınamaz
create or replace function public._sahiplik_kontrol_test(p_test uuid) returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.tests t join public.apps a on a.id = t.app where t.id = p_test and a.sahiplik_onay) then
    raise exception 'Bu uygulamanın sahipliği henüz onaylanmadı.';
  end if;
end $$;

-- teste_katil: sahiplik onayı şartı eklendi
create or replace function public.teste_katil(p_test uuid)
returns public.uye_durum language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_t public.tests; v_sahip uuid; v_n int; v_durum public.uye_durum;
begin
  perform public._bakim_kontrol();
  if v_uid is null then raise exception 'Giriş yapmalısın.'; end if;
  select * into v_t from public.tests where id = p_test for update;   -- aynı anda 16. kişi giremez
  if not found or v_t.durum <> 'kayit' then raise exception 'Bu teste kayıt kapalı.'; end if;
  select sahip into v_sahip from public.apps where id = v_t.app;
  if v_sahip = v_uid then raise exception 'Kendi uygulamanı test edemezsin.'; end if;
  perform public._sahiplik_kontrol_test(p_test);
  if exists (select 1 from public.test_members where test = p_test and uye = v_uid) then
    raise exception 'Bu teste zaten kayıtlısın.';
  end if;
  select count(*) into v_n from public.test_members where test = p_test;
  if v_n >= 15 then raise exception 'Test dolu.'; end if;
  v_durum := case when v_n < 12 then 'kayitli' else 'yedek' end;
  insert into public.test_members (test, uye, sira, durum) values (p_test, v_uid, v_n + 1, v_durum);

  if v_n + 1 = 15 then   -- doldu: yarın herkes için başlar, geliştirici borçlanır
    update public.tests set durum = 'suruyor', baslangic = current_date + 1 where id = p_test;
    update public.test_members set durum = 'aktif' where test = p_test and durum = 'kayitli';
    perform public._puan_ekle(v_sahip, -v_t.borc, 'Test başladı: 15 testçi', p_test);
    insert into public.notifications (uye, tur, veri)
      select uye, 'test_basladi', jsonb_build_object('test', p_test) from public.test_members where test = p_test
      union all select v_sahip, 'test_basladi', jsonb_build_object('test', p_test);
  end if;
  return v_durum;
end $$;
