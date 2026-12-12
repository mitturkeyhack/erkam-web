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
- Uygulamalar: yalnız Erkam (sosyal ağ) Google Play kapalı testte → "Teste katıl"; diğerleri "Geliştiriliyor".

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
3. Eski site mitturkeyhack.github.io/Erkam/site kapatılabilir (Erkam deposu docs/site). Numara eski commit geçmişinde duruyor; temizlemek için kullanıcının onayı gerekir (geçmiş yeniden yazılır).
