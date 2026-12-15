-- Kanıtı Gemini okur: kanıt gelince kanit_kontrol fonksiyonu çağrılır (pg_net).
-- Eski "ekran saati o güne aitse anında onay" kuralı kaldırıldı (dosya saati sahte olabilir).
alter table public.proofs add column ai_sonuc jsonb, add column ai_at timestamptz;
alter table public.supheler drop constraint supheler_tur_check;
alter table public.supheler add constraint supheler_tur_check check (tur in ('ayni_cihaz','ayni_ag','ayni_kanit','ai_supheli'));

create or replace function public._kanit_oto_kontrol() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.supheli or new.dosya is null then return new; end if;
  perform net.http_post(
    url := 'https://wpdktslokvltfvzffifn.supabase.co/functions/v1/kanit_kontrol',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-anahtar',(select cron_anahtar from public.system_settings where id = 1)),
    body := jsonb_build_object('proof', new.id));
  return new;
end $$;

-- Yalnız sunucu (service_role) çağırır. p_karar: 'onay' | 'supheli' | 'belirsiz'
create function public.kanit_ai_karar(p_proof uuid, p_karar text, p_sonuc jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pr public.proofs;
begin
  update public.proofs set ai_sonuc = p_sonuc, ai_at = now() where id = p_proof and durum = 'bekliyor' returning * into v_pr;
  if not found then return; end if;
  if p_karar = 'onay' then
    perform public._kanit_onayla(p_proof, 'oto_onay');
  elsif p_karar = 'supheli' then
    update public.proofs set supheli = true where id = p_proof;
    insert into public.supheler (tur, uye, test, proof) values ('ai_supheli', v_pr.uye, v_pr.test, p_proof);
  end if;
end $$;
revoke execute on function public.kanit_ai_karar(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.kanit_ai_karar(uuid, text, jsonb) to service_role;

-- Kanıt için gereken bilgiler (yalnız sunucu)
create function public.kanit_bilgi(p_proof uuid)
returns table (dosya text, gun int, gun_tarihi date, uygulama text, paket text, yuklenme timestamptz, durum text)
language sql stable security definer set search_path = '' as $$
  select pr.dosya, pr.gun, t.baslangic + (pr.gun - 1), a.ad, a.package_name, pr.created_at, pr.durum::text
    from public.proofs pr join public.tests t on t.id = pr.test join public.apps a on a.id = t.app where pr.id = p_proof;
$$;
revoke execute on function public.kanit_bilgi(uuid) from public, anon, authenticated;
grant execute on function public.kanit_bilgi(uuid) to service_role;
