# Erkam web — çalışma notları (yeni oturum buradan başlar)

Sahip: Sadullah Akça ("Erkam"), erkamsocialmedya@gmail.com. Türkçe konuş.
Kurallar: Tasarımı o onaylamadan koda başlama. GitHub'a/yayına ancak o "ekle/yayınla" deyince gönder.
Telefon numarası sitede ASLA olmayacak. İletişim: e-posta + Instagram @erkam.app.

## Şu an
- Yayında: https://erkam-web.vercel.app (Vercel projesi `erkam-web`, takım `mitturkeyhack`, main'e her push otomatik yayınlanır).
- Tasarım (Claude Design canvas): https://claude.ai/artifact/5ZHXKPqG2YNdFqukp46cd9 — sayfalar: Main, Mobile, Imece, ImeceMobil, ImeceEposta, Yonetim, Hesap, Yasal.
- Bu depo: `design/` (tasarımın .dc.html kopyaları) → `python3 build.py design` → `site/` (Vercel `site/`'ı yayınlar, `vercel.json`).
- `src/mini.js`: şablonu (`{{x}}`, `<sc-if>`, `<sc-for>`, `onClick="{{fn}}"`) tarayıcıda çizen küçük çalışma kodu + DOM eşitleme.
- 1. aşama BİTTİ: ana sayfa (uygulama atölyesi, uygulamalar, Erkam kapalı test, SSS, teklif formu → mailto, TR/EN), yasal.html (6 belge, #kvkk gibi), imece.html (yakında sayfası), 404, sitemap.
- İmece grafiği `static/data/imece.js` ile örnek sayı gösteriyor (`ornek: true` → "Örnek görünüm").

## Kararlar
- Film stüdyosu ve Taslak kaldırıldı; site = "Uygulama atölyesi". Kredi sistemi kaldırıldı. Sadece İmece puanı var (satılmaz, paraya çevrilmez).
- Sitede ödeme yok. Ücretli iş olursa yazılı sözleşme + havale (%50 başta, kalan teslimde), 2 düzeltme turu.
- Giriş: Google + e-posta sihirli bağlantı (Apple yok).
- Yasal metinlerde veri sorumlusu "Sadullah Akça"; adres yok; yetkili yer Afyonkarahisar. Kalan yer tutucular: [TARİH], [ALAN ADI].
- İmece puan modeli (onaylandı 2026-12-13): "Önce aç, testle öde". İlk uygulamayı puan biriktirmeden açarsın; test başlayınca puan eksiye düşer (borç, en fazla -225). Başkasını test ettikçe her onaylı gün +1. Borç kapanmadan 2. uygulama açılmaz. Testi bırakan: güven düşer, yeni test açamaz; ama onun testçilerinin puanı her durumda ödenir. Başlangıç 30 puan hediyesi KALDIRILDI.
- Her test 15 kişi (12+3 yedek) dolmadan başlamaz; dolunca 14 gün herkes için aynı gün başlar. 10 günde dolmazsa geliştirici iptal edebilir, kimse kaybetmez.
- Google Grubu katılımı: sunucu erkamsocialmedya@gmail.com gelen kutusundaki grup bildirimlerini Gmail API (salt okuma) ile okuyup `google_group_onay` işaretler (2. aşamada denenecek). Yedek kontrol: ilk günün kanıtı yüklenebildiyse gruptadır.
- Kanıt görseli: tarayıcıda WebP 100–150 KB'a küçültülür; onaylanınca silinir (hash + perceptual hash + saat kalır); reddedilen, itiraz bitene kadar saklanır.
- Ücretli test paketi YOK (puan satılmaz; Google para ile bulunan testçileri reddedebilir).
- E-posta girişi için özel SMTP (Gmail uygulama şifresi ya da Resend) şart; Supabase'in kendi e-postası çok sınırlı.
- Uygulamalar: yalnız Erkam (sosyal ağ) Google Play kapalı testte → "Teste katıl"; diğerleri "Geliştiriliyor".

## Yol haritası (2026-12-14, Gemini taslağıyla karşılaştırıldı)
DİKKAT: İmece = Android geliştiricilerinin karşılıklı KAPALI TEST topluluğu. Genel "dayanışma/talep-destek" platformu DEĞİL.
Gemini'nin önerdiği `imece_posts`, `imece_contributions` gibi genel tablolar KULLANILMAYACAK; doğru yapı `supabase/schema.sql`
(apps, tests, test_members, proofs, appeals, puan_hareketleri, system_settings). Eklenecek: `notifications` tablosu,
`profiles.rol` (uye / kidemli / yonetici).

- Faz 1 — İmece çekirdeği: Supabase Auth (Google + e-posta, özel SMTP), RLS, sunucu fonksiyonları (join_test kilitli,
  submit_proof, onay/otomatik onay), Hesabım, İmece sayfaları, Turnstile, pg_cron ile otomatik işler
  (Vercel ücretsiz planında cron günde 1 kez çalışır; zamanlı işler Supabase pg_cron + Edge Functions'ta).
  Önce design/Imece.dc.html ve İmece kuralları metni yeni puan modeline göre güncellenip onaylanır.
- Faz 2 — Yönetim paneli (design/Yonetim.dc.html): kanıtlar, itirazlar, kullanıcılar, bakım anahtarı, 2FA.
- Faz 3 — Büyüme:
  1. 20 kişilik deneme turu (Telegram grubundan), sonra 1500 kişilik duyuru.
  2. Telegram botu (hatırlatma ve bildirim; topluluk Telegram'da olduğu için önce bu).
  3. Instagram otomasyonu EN SON: resmi Meta Graph API (Instagram profesyonel hesap + Meta uygulaması + DM izni için
     Meta uygulama incelemesi gerekir). O zamana kadar Meta Business Suite'in ücretsiz otomatik yanıtları kullanılır.
     Tablolar o zaman eklenir: ig_automation_rules, ig_messages, ig_scheduled_posts (ig_conversations/ig_bot_settings gereksiz,
     ayarlar system_settings'e).

## Sıradaki işler
1. Alan adı (Natro): kullanıcı alınca Vercel'e ekle (`add_project_domain`), Natro DNS: kök için A 76.76.21.21, www için CNAME cname.vercel-dns.com (Vercel'in o an verdiği değerleri kontrol et). Sonra og:image/sitemap'teki erkam-web.vercel.app adresini değiştir, yasal metinlerde [ALAN ADI] doldur.
2. 2. aşama (Supabase, ücretsiz plan; kullanıcı hesap açmalı):
   - Auth: Google + e-posta magic link. Hesabım sayfasını (design/Hesap.dc.html) derle.
   - İmece: `supabase/schema.sql` taslağı var. RLS zorunlu; puan/emanet işlemleri sadece sunucu fonksiyonlarında.
   - Kanıt ekran görüntüleri: Storage, EXIF silme, 30 gün sonra silme.
   - Cron (edge functions): Play link kontrolü, hatırlatma e-postası, 48 saat otomatik onay, 3 gün kaçıran → yedek, haftalık özet.
   - Grafik: `data/imece.js` yerine `imece_sayac` view'ından oku, `ornek:false`.
   - Teklif formu: mailto yerine edge function + e-posta.
   - Yönetim paneli (design/Yonetim.dc.html), 2FA.
3. Puan modeline göre güncellenecekler: design/Imece.dc.html (30 puan hediye, 225 kilit ifadeleri, Hesap Defteri), Yasal.dc.html İmece kuralları + İptal/iade (İmece puanları) metinleri. Önce tasarım, kullanıcı onaylayınca kod.
4. Eski site mitturkeyhack.github.io/Erkam/site kapatılabilir (Erkam deposu docs/site). Numara eski commit geçmişinde duruyor; temizlemek için kullanıcının onayı gerekir (geçmiş yeniden yazılır).
