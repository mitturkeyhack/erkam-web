-- Geliştirici paneli (tasarım GelistiriciPanel.dc.html, onaylı 2026-12-15): kendi uygulamalarının testleri tek çağrıda.
-- Testçilerin yalnız ilk adı görünür; e-posta paylaşılmaz.
create function public.gelistirici_paneli() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'test', t.id, 'app', a.id, 'ad', a.ad, 'paket', a.package_name, 'durum', t.durum, 'baslangic', t.baslangic,
    'sahiplik', a.sahiplik_onay,
    'gun', case when t.baslangic is null then 0 else least(14, greatest(1, current_date - t.baslangic + 1)) end,
    'uyeler', (select coalesce(jsonb_agg(jsonb_build_object('uye', m.uye, 'ad', coalesce(nullif(split_part(p.ad, ' ', 1), ''), 'Testçi'),
        'durum', m.durum, 'kazanilan', m.kazanilan, 'geri_bildirim', m.geri_bildirim_tamam) order by m.sira), '[]')
      from public.test_members m join public.profiles p on p.id = m.uye where m.test = t.id),
    'kanitlar', (select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'uye', pr.uye, 'gun', pr.gun, 'durum', pr.durum, 'dosya', pr.dosya,
        'supheli', pr.supheli, 'neden', pr.ai_sonuc ->> 'aciklama', 'zaman', pr.created_at) order by pr.gun, pr.created_at), '[]')
      from public.proofs pr where pr.test = t.id)
  ) order by t.created_at desc), '[]')
  from public.tests t join public.apps a on a.id = t.app
  where a.sahip = auth.uid() and t.durum <> 'iptal' $$;
revoke execute on function public.gelistirici_paneli() from public, anon;
grant execute on function public.gelistirici_paneli() to authenticated;
