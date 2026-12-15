# Erkam web — çalışma notları (yeni oturum buradan başlar)

Sahip: Sadullah Akça ("Erkam"), erkamsocialmedya@gmail.com. Türkçe konuş.
Kurallar: Tasarımı o onaylamadan koda başlama. GitHub'a/yayına ancak o "ekle/yayınla" deyince gönder.
Telefon numarası sitede ASLA olmayacak. İletişim: e-posta + Instagram @erkam.app.

## Şu an
- Yayında (2026-12-15 13:10 Faz 1 main'e birleşti, CANLI): https://erkam-web.vercel.app (Vercel projesi `erkam-web`, takım `mitturkeyhack`, main'e her push otomatik yayınlanır).
- Tasarım (Claude Design canvas): https://claude.ai/artifact/5ZHXKPqG2YNdFqukp46cd9 — sayfalar: Main, Mobile, Imece, ImeceMobil, ImeceEposta, Yonetim, Hesap, Yasal.
- Bu depo: `design/` (tasarımın .dc.html kopyaları) → `python3 build.py design` → `site/` (Vercel `site/`'ı yayınlar, `vercel.json`).
- `src/mini.js`: şablonu (`{{x}}`, `<sc-if>`, `<sc-for>`, `onClick="{{fn}}"`) tarayıcıda çizen küçük çalışma kodu + DOM eşitleme.
- 1. aşama BİTTİ: ana sayfa (uygulama atölyesi, uygulamalar, Erkam kapalı test, SSS, teklif formu → mailto, TR/EN), yasal.html (6 belge, #kvkk gibi), imece.html (yakında sayfası), 404, sitemap.
- İmece grafiği `static/data/imece.js` ile örnek sayı gösteriyor (`ornek: true` → "Örnek görünüm").

## >>> YAPILACAKLAR (2026-12-15 18:25, Claude incelemesi — kullanıcı onayladı, SIRAYLA) <<<
Antigravity işleri (023–027, Telegram, logo, vitrin medyası, 1 GB temizlik) incelendi: kritik sorun YOK. Sırayla yapılacak:
1. DEPOLAMA KOTASI KORUMASI: 'vitrin' kovasında yükleme yalnız <uid>/simge/ ve <uid>/ornek/ altına; kişi başına en fazla 10 dosya
   (storage.objects insert politikasında kendi klasöründeki dosya sayısı < 10). Kötüye kullanımla 1 GB dolmasın.
2. YETİM DOSYA TEMİZLİĞİ: gunluk_rapor 07:00'de hiçbir apps.simge / apps.ornek_gorseller satırına bağlı olmayan, 2 günden eski 'vitrin' dosyalarını silsin
   (yalnız service_role RPC: vitrin_yetim_dosyalar()). Ayrıca 'kanitlar' kovasında proofs/apps'a bağlı olmayan eski dosyalar (2 yetim kanıt dosyası var).
3. 'vitrin oku: herkese açık' SELECT politikasını kaldır (kova public; görseller /object/public/ ile zaten açılır; politika listelemeye ve uid görünmesine izin veriyor).
   Kaldırdıktan sonra vitrin/Testlerim/Geliştirici/Hesabım/itiraz'da logo ve ekranların hâlâ göründüğünü kontrol et (Erkam.vitrinUrl public URL kullanmalı).
4. Süren testte (kayit/suruyor/durdu) geliştirici kendi örnek ekranlarını ve simgesini SİLEMESİN / ÜZERİNE YAZAMASIN (vitrin sil/güncelle politikasına test durumu şartı).
5. Kalanlar: sahiplik_kontrol SSRF filtresi (127/8, 10/8, 172.16/12, 192.168/16, 169.254/16, 0.0.0.0, ::1, fc00::/7, fe80::/10; redirect:'manual' + her yönlendirmeyi tekrar kontrol);
   Supabase panelinden sa_test ve ornek_yukle_gecici fonksiyonlarını sil (kullanıcı yapar ya da API); gerçek Turnstile ile e-posta girişi telefondan denensin.
6. GELİŞTİRİCİ PANELİ YENİDEN TASARIM (kullanıcı isteği): şu anki hâli yeterince profesyonel değil. "Sanki ayrı bir uygulamadaymış gibi" olmalı:
   kendi kabuğu (Erkam Geliştirici / Erkam Console gibi ayrı kimlik), masaüstünde sabit sol kenar çubuğu + üst çubuk (uygulama seçici, dil, profil), telefonda alt sekme çubuğu
   (Genel · Kanıtlar · Testçiler · Analitik · Ayarlar), ana siteden farklı ama Erkam renkleriyle (#0A1220 lacivert, #10B981 yeşil) koyu/açık tema, cam kartlar, akıcı geçişler.
   İçerik: özet kartları, günlük kanıt grafiği, Google'a hazır halkası, testçi×gün ısı haritası, onay kuyruğu, testçiler listesi, geri bildirimler, ayarlar (uygulama bilgisi/logo/örnek ekranlar).
   ÖNCE Claude Design canvas'ta (artifact 24e689aa-b8f6-46dd-a36a-24caac8f2934) masaüstü + telefon tasarımı → KULLANICI ONAYI → kod. dataviz kurallarına uy.

## >>> TELEGRAM BOTU 3 YENİ ÖZELLİK (2026-12-15 20:10, CANLI) <<<
- 030 UYGULANDI: profiles.tg_gelistirici; telegram_bekleyen_kanit (çok testli testçinin fotoğrafı seçim için 30 dk bekler);
  tg_kanit_gonder / tg_bugun_testler / tg_kanit_karar / _tg_ogle_uyari (yalnız service_role); tetikleyici tg_gelistirici_kanit (ai_at ilk dolunca + bekliyor → sahibe 'gelistirici_kanit');
  pg_cron 'imece-telegram-ogle' 09:00 UTC = 12:00 TR.
- telegram v3 (+ kanit.ts, imagescript ile JPEG ≤290 KB + 8x8 aHash + sha256): testçi bota FOTOĞRAF atar → kanıt (açıklama = günlük soru cevabı); birden çok test varsa düğmeyle seçer.
  Callback'ler: kt:<test>, kk:o|r:<proof> (geliştirici onay/ret, mesaj başlığına sonuç yazılır), mute/unmute:gelistirici. /yardim ve /bugun'a fotoğraf ipucu.
- telegram_gonder v2: 'gelistirici_kanit' (sendPhoto + imzalı URL, gönderim anında kanıt hâlâ bekliyor mu kontrol — Gemini onaylamışsa atlar), 'kacirma_uyari' (2 gün kaçıran + bugün yok).
- Deneme (geri alındı): bugün testleri, öğlen uyarısı kuyruğa 1, kanıt eklendi, aynı gün 2. kanıt 'zaten_var', testçi kendi kanıtına karar 'yetkisiz'. Canlı kod = repo (bayt bayt karşılaştırıldı).
  Gerçek fotoğrafla uçtan uca deneme, ilk test başlayınca yapılmalı.

## >>> YAYIN (2026-12-15 19:45)## >>> YAYIN (2026-12-15 19:45): main = faz1, HER ŞEY CANLI (Erkam Console dahil) <<<
- İmece ekran görüntüleri: ışık kutusu parmakla kaydırılır (scroll-snap .lb-iz, noktalar, oklar, ←/→/Esc), şerit 148px + mıknatıslı kaydırma. Canlıda Erkam'ın 3 ekranıyla 375/1440 denendi.
- Telegram botu kontrol: kurulum ucu 9/9 ok, webhook bağlı, bekleyen güncelleme 0, imece-telegram cron başarılı.
- Kayıt sınırı 20 (şu an 3 aktif hesap) → Telegram duyurusunda ilk 17 kişi girer, gerisi sira.html'de bekler; yonetim.html'den artırılır.
- SIRADAKİ: Telegram grubuna duyuru (metin kullanıcıda), Instagram @erkam.app profil düzeni (kullanıcı yapar), 5b panelden sa_test + ornek_yukle_gecici sil, 5c Turnstile telefondan.

## >>> YAPILDI (2026-12-15 19:40, Claude)## >>> YAPILDI (2026-12-15 19:40, Claude) — 6. İŞ: ERKAM CONSOLE KODLANDI (faz1'de, main'e "yayınla" bekliyor) <<<
- Tasarım ONAYLI ("ok devam"): canvas sayfası "Geliştirici Konsolu" (KonsolMasaustu + KonsolTelefon; kullanıcı masaüstünde iki harfli renkli avatar,
  testçi başına mini halka grafik, Telegram "Bağlı" kartı ekledi). Kopyaları: design/GelistiriciKonsol.dc.html, design/GelistiriciKonsolTelefon.dc.html.
- Kod: src/konsol.html (şablon), src/konsol_helmet.html (CSS, ≤820px'te kenar çubuğu gizli + alt sekme çubuğu), src/konsol.js (Page sınıfı + KONSOL_EN sözlüğü).
  build.py build_dev artık bunları gelistirici.html'e derler (eski GelistiriciPanel kullanılmıyor). Tema (koyu/açık) localStorage 'erkam-konsol-tema'; dil 'erkam-lang'.
  Bölümler hash ile: #genel #kanitlar #testciler #analitik #geri-bildirim #ayarlar. Geri bildirim = proofs.cevap (günlük soru cevapları; ayrı geri bildirim metni tablosu YOK).
  Toplu onay/ret = sırayla kanit_karar. Gemini kararı istemcide: oto_onay→onay, supheli→şüpheli, ai_at var→belirsiz, yoksa "bakıyor".
- 029 UYGULANDI: gelistirici_paneli() ek alanlar (opt_in, gizlilik, soru, ornekler, kilitli; üyede kacirilan/sira; kanıtta ai, cevap). Eski alanlar aynı.
- mini.js: 'mouseover','mouseout' olayları eklendi (grafik ipucu). imece.html: #ekle adresi "Uygulama ekle" sekmesini açar.
- Deneme: sahte erkam.js + 15 testçili 9. gün verisiyle Playwright 1440 + 375, TR + EN, 6 bölüm: konsol hatası 0, yatay taşma 0; boş/hata/kayıt/açık tema; toplu onay 7 RPC.
  Gerçek hesapla denenmedi (canlıda kullanıcının uygulaması kayıt aşamasında).

## >>> YAPILDI (2026-12-15 18:50, Claude) — YAPILACAKLAR 1–5a CANLI <<<
- Migration `028_storage_kota_kilit_yetim.sql` UYGULANDI:
  - 'vitrin' yükleme yalnız `<uid>/simge/x` ve `<uid>/ornek/x` (tam 2 klasör derinliği), kişi başı EN FAZLA 10 dosya (`_vitrin_dosya_sayisi()`, security definer, auth.uid()).
  - "vitrin oku: herkese açık" KALDIRILDI; yerine "vitrin oku: kendi klasörüm" (yalnız sahip kendi klasörünü görür — upsert için gerekli). Anon listeleme `[]` döner; görseller /object/public/ ile açılıyor.
  - Kilit: `_vitrin_kilitli_app(app)` = test `suruyor`/`durdu`, ya da `kayit` + `sahiplik_onay` (vitrine çıkmış). `kayit`+onaysız kilitsiz, çünkü ekleme akışında örnekler uygulama_ekle'den SONRA yükleniyor.
    sil/güncelle politikaları `_vitrin_kilitli(name)` ile; `simge_ekle`/`ornek_gorsel_ekle` 'vitrin_kilitli:' hatası verir. Test bitti/kapandı → serbest.
  - `vitrin_yetim_dosyalar()`, `kanit_yetim_dosyalar()` (yalnız service_role): bağsız + 2 günden eski dosyalar (kanıt: proofs.dosya / apps.sahiplik_gorsel / apps.ornek_gorseller / itirazlar.ek_dosya).
- `gunluk_rapor` v7: yetimleri siler, raporda "(yetim: vitrin X, kanıt Y)". Elle çalıştırıldı: 200, silinen 0 (2 yetim kanıt bugün yüklendiği için 17 Aralık 07:00'de silinecek).
- `src/erkam.js msg()`: kota/RLS reddi ve vitrin_kilitli için TR/EN mesaj. imece.html: örnek ekran yükleme hatası artık sessizce yutulmuyor.
- `sahiplik_kontrol` v8: `guvenli_fetch.ts` (https+443, yerel adlar yok, DNS A/AAAA çözüp tüm IP'ler denetlenir: 0/8,10/8,127/8,100.64/10,169.254/16,172.16/12,192.168/16,224+, ::, ::1, ::ffff:iç, fc00::/7, fe80::/10, ff00::/8;
  redirect:'manual', en fazla 3 yönlendirme, her adım denetlenir). Deno ile 30 birim denemesi geçti. DİKKAT: canlıda Deno.resolveDns'in çalıştığı gerçek kullanıcıyla henüz denenmedi —
  "sayfa" yolu hep "kodu bulamadık" derse ilk şüphe bu (log: Supabase › Edge Functions › sahiplik_kontrol).
- Deneme: kota/kilit/yetim SQL ile tek blokta denendi ve tamamen geri alındı (10 kabul, 11. ret, yanlış klasör ret, başkasının dosyası 0 görünür, süren testte üzerine yazma 0 satır,
  RPC'ler ret, test bitince kabul, Erkam'ın bağlı dosyaları yetim listesinde YOK). Playwright canlı vitrin 1440+375: logo + çekmecede 3 ekran yükleniyor, konsol hatası/taşma yok.
  Giriş gerektiren sayfalar (Testlerim, Geliştirici, Hesabım, itiraz) gerçek oturumla denenmedi; hepsi aynı public URL'yi (Erkam.vitrinUrl/simgeUrl) kullanıyor.
- KALAN: 5b sa_test + ornek_yukle_gecici panelden silinecek (MCP'de silme aracı yok); 5c telefondan gerçek Turnstile e-posta girişi; 6 geliştirici konsolu tasarımı.

## >>> DEVİR NOTU (2026-12-15 17:50) — BURADAN BAŞLA <<<
Durum: Faz 1 + **Telegram Botu (`@ErkamImeceBot`)** + **Hesabım Telegram kartı** + **Geliştirici paneli mobil/TR-EN** + **Zorunlu logo, Vitrin ekran görüntüleri ve 1 GB kota/otomatik temizlik** BİTTİ ve CANLI (`main = faz1`, https://erkam-web.vercel.app). Çalışma dalı `faz1`; her iş bitince `faz1` → `main` birleştir (yayın izni verildikçe).

### Antigravity'de bunları yaptım (2026-12-15, Claude'a devir özeti)
1. **TELEGRAM BOTU (`@ErkamImeceBot`, kullanıcı adı onaylı, profil resmi `erkam-simge.png`):**
   - **Secret:** Kullanıcı `TELEGRAM_TOKEN` değerini Supabase › Edge Functions › Secrets'a koydu (kodda/sohbette asla yok).
   - **Supabase Migration `023_telegram_bot.sql` (UYGULANDI):**
     - `profiles` yeni sütunları: `telegram_id bigint unique`, `telegram_ad text`, `telegram_bagli_at timestamptz`, `tg_kod_hash text` (yalnız SHA-256 özet; ham kod saklanmaz), `tg_kod_bitis timestamptz` (15 dk tek kullanımlık), `tg_hatirlatma boolean default true`, `tg_onay boolean default true`. Kısmi indeksler: `profiles_tg_kod_idx`, `profiles_tg_aktif_idx`.
     - `system_settings`: `telegram_webhook_secret text` eklendi (32 bayt rastgele hex; `system_settings` hâlâ RLS açık ve herkese tamamen kapalı!).
     - Yeni sunucu tabloları (RLS açık, politika yok → yalnız `service_role`/sunucu): `telegram_kuyrugu` (kısmi indeks + FK indeksli), `telegram_hiz` (dakikada 20 kullanıcı hız sınırı, `_tg_hiz_kontrol`).
     - İstemci RPC'leri (`authenticated` only, `auth.uid()` + `_hiz_siniri` korumalı): `telegram_kod_olustur()` (15 dk URL-safe kod + hash), `telegram_kaldir()`, `telegram_ayar(p_hatirlatma, p_onay)`.
     - Ek `AFTER` tetikleyiciler (mevcut e-posta kuyruğu/iş mantığına dokunulmadı): `tg_profil` (sıradan çıktın/kayıt açıldı), `tg_test` (test yarın başlıyor testçi+geliştirici, test bitti özet), `tg_kanit` (kanıt red, kanıt onay +1), `tg_uye` (testten çıkarıldın 3 gün kaçırma, yedekten aktife geçiş).
     - `pg_cron`: `imece-telegram` (`* * * * *`, bekleyen varsa `telegram_gonder` çağırır) ve `imece-telegram-hatirlatma` (`0 17 * * *` = her akşam **20:00 Europe/Istanbul**, `_tg_aksam_hatirlatma()` ile eksik aktif testçilere kullanıcı başına tek toplu hatırlatma yazar + eski `telegram_hiz` kayıtlarını temizler).
   - **Supabase Migration `024_telegram_dil.sql` (UYGULANDI):**
     - `telegram_dil (tg_id bigint primary key, dil text check in ('tr','en'), updated_at timestamptz)` (RLS açık, yalnız sunucu). Bağlı olmayan kullanıcıların seçtiği dili kalıcı tutar (böylece İngilizce seçince sonraki mesajda telefon diline geri dönmez).
   - **Edge Function `telegram` (v2, `verify_jwt=false`, DEPLOY EDİLDİ):**
     - Webhook doğrulaması: `X-Telegram-Bot-Api-Secret-Token` sabit-zamanlı kontrol (`system_settings.telegram_webhook_secret`), eşleşmezse `401`.
     - Korumalı kurulum ucu: `POST /functions/v1/telegram?kurulum=1` + `x-cron-anahtar` (`setWebhook`, `setMyName`, `setMyShortDescription`, `setMyDescription` TR+EN "Bu bot ne yapabilir?", `setMyCommands` TR + default EN) — çalıştırıldı ve tümü `ok:true`.
     - Akıllı dil: İlk `/start`'ta çift dilli (TR/EN) seçici; dil değişince hem `telegram_dil` + `profiles.dil` güncellenir hem de `setMyCommands` (`scope: chat`) ile o kullanıcının `/` komut menüsü anında yeni dile geçer; İngilizce modda puan hareket nedenleri de çevrilir.
     - Komutlar (TR & EN): `/start`, `/durum` (`/status`), `/bugun` (`/today`), `/puan` (`/points` — bakiye, borç, güven, rol, kıdemli şartı, son 5 hareket), `/vitrin` (`/explore`), `/dil` (`/language`), `/yardim` (`/help`), `/bagla_kaldir` (`/unlink`). Satır içi düğmeler: siteye giden `Kanıt yükle`, `Teste katıl`, `İtiraz et`, `Geliştirici paneli`, bot içi `🔕 Kapat / 🔔 Aç`.
   - **Edge Function `telegram_gonder` (`verify_jwt=false`, `x-cron-anahtar` korumalı, DEPLOY EDİLDİ):**
     - `telegram_kuyrugu` göndericisi (TR/EN, güncel puan/güven profilden okunur, 403 engelleyen bağlantıyı temizler, 429 `retry_after` bekler, 3 denemede `hata`).
   - **Gerçek deneme yapıldı ve temizlendi:** Kullanıcının kendi Telegram hesabı `@Atrres06` (`erkamsocialmedya` profiline bağlı bırakıldı), 8 bildirim tipinin hepsi gerçek kuyruktan gönderildi (`gonderildi`), deneme kuyruk satırları silindi (`kuyruk = 0`).
2. **HESABIM SAYFASI (`build.py` → `site/hesap.html`):**
   - Genel bakışta bağlı değilken ince Telegram hatırlatma şeridi (`Telegram'a bağla →`).
   - Ayarlar › Bildirimler'in altında yeni `#telegram` bölümü: bağlı değilken "Telegram'a bağla" düğmesi → `telegram_kod_olustur` RPC → `t.me/ErkamImeceBot?start=<kod>` + 15 dk geri sayım + 4 sn & odaklanınca otomatik yenileme → bağlıyken `@kullanici` + tarih + **Akşam hatırlatması (20:00)** ve **Kanıt onaylandı (+1 puan)** switchleri (`telegram_ayar`) + onay pencereli **"Bağlantıyı kaldır"** (`telegram_kaldir`). TR/EN, masaüstü + 375px mobil Playwright sıfır hata/taşma.
3. **GELİŞTİRİCİ PANELİ (`build.py` → `site/gelistirici.html`, kullanıcı B tasarımını seçti):**
   - Boş ekranda (`Henüz uygulaman yok`) menünün Türkçe ve eski tasarım öğeleriyle çıkması düzeltildi (`v.menu` artık boş durumdan önce hesaplanır).
   - TR/EN dil düğmesi eklendi (masaüstünde sağ üstte, mobilde sol menünün dibinde).
   - Mobil görünüm (≤820px): tam ekran (`min-height: calc(100vh - 24px)`) tek cam kart içinde solda orantılı dikey menü (`132px`, `erkam` + 4 menü öğesi + en altta TR/EN) ve sağda içerik yan yana. 375px mobil ve masaüstü Playwright sıfır hata/taşma.
4. **CANLI VERİTABANI DURUMU:**
   - Eski deneme **Erkam** uygulaması ve testi (kullanıcının isteğiyle) silindi (`apps = 0`, `tests = 0`); kullanıcı şimdi gerçek Erkam uygulamasını yeniden ekleyecek.
   - 3 hesap duruyor (`erkamsocialmedya` = yonetici, `@Atrres06` Telegram bağlı; `Sadullah Akça` = uye; `AHMET Akbmit` = uye), puanlar `0`.
   - Gizli değerler: `system_settings` (`cron_anahtar`, `tuz`, `telegram_webhook_secret`) YALNIZ sunucu okur; Edge Function secrets: `SMTP_PASS`, `GEMINI_API_KEY`, `GOOGLE_SA_JSON`, `TELEGRAM_TOKEN`.
   - Cron işleri (10 adet): `imece-gunluk` (00:30 TR), `imece-oto-onay` (saatlik), `imece-gunluk-rapor` (07:00 TR), `imece-eposta` (2 dk), `imece-kanit-tekrar` (5 dk), `imece-itiraz-sure`, `imece-cihaz-temizle`, `yonetici-oturum-temizle`, `imece-telegram` (1 dk), `imece-telegram-hatirlatma` (20:00 TR).
   - Dokunulmayanlar: giriş (Google + sihirli bağlantı + Turnstile), İmece akışı, Gemini kanıt kontrolü, itiraz, e-postalar (`eposta_kuyrugu` + `eposta_gonder`), yönetim paneli.
5. **UYGULAMA LOGOSU ZORUNLU (2026-12-15 15:20, CANLI):**
   - **Migration `025_uygulama_logosu.sql` (UYGULANDI):** `apps.simge text` (check: 5–300 karakter, `^[a-zA-Z0-9._/-]+$`, `..` yok, başta/sonda `/` yok). Yeni **herkese açık** Storage kovası `simgeler` (512 KB, webp/png/jpeg/gif/avif); politikalar: herkes okur, oturumlu kullanıcı yalnız kendi `<uid>/` klasörüne yükler/günceller/siler. `simge_ekle(p_app, p_dosya)` RPC (yalnız sahip, `_hiz_siniri` 10/60 sn, yol `<uid>/...`). `uygulama_ekle(..., p_gunluk_soru, p_simge default null)` (eski 5 argümanlı sürüm kaldırıldı, geriye dönük uyumlu). `imece_vitrin()` sonuna `simge` sütunu (anon da görür), `gelistirici_paneli()` uygulamalarına `simge` eklendi.
   - **`src/erkam.js`:** `Erkam.simgeUrl(yol)` → `.../storage/v1/object/public/simgeler/<yol>`; `apps_simge_check` için anlaşılır hata.
   - **İmece (`build.py` → `site/imece.html`):** 1. adımda gerçek logo seçici (`#icon-file`, `accept="image/*"`), tarayıcıda ortadan kare kırpılıp **256×256 WebP ≤100 KB**'a küçültülür + önizleme + "Logoyu değiştir". Logo yoksa 2. adıma geçilmez: TR "Uygulamanın logosunu (simge) ekle." / EN "Add your app icon (logo).". Gönderimde `simgeler/<uid>/simge-<sha16>.webp` yüklenir, `uygulama_ekle(p_simge)` çağrılır. Logolar: vitrin kartı, detay çekmecesi, Testlerim, Benim uygulamalarım, 4. adım özeti (`object-fit: cover; border-radius: 23%`); simge yoksa eski baş harf yedeği.
   - **Geliştirici paneli:** başlıkta uygulama logosu + uygulama hap düğmelerinde 20px logo. **Hesabım:** test kartlarında logo (`app:apps(ad,simge)`).
   - **Erkam:** `site/img/erkam-simge.png` → `simgeler/3fdcd9d1-12d9-4445-97d0-3adc98277690/erkam-simge.png` yüklendi ve canlı Erkam uygulamasına (`com.mitturkeyhack.erkam`) bağlandı (vitrinde görünüyor). Bunun için `ornek_yukle_gecici` geçici olarak yeniden deploy edildi, sonra tekrar 404 boş koda döndürüldü (panelden silinebilir).
   - `vercel.json` CSP `img-src` zaten Supabase'i içeriyor (değişmedi). Playwright masaüstü + 375px: canlı vitrin/çekmece logosu, zorunlu uyarı TR/EN, küçültme, Testlerim/Geliştirici/Hesabım — sıfır hata, sıfır taşma.
6. **VİTRİN MEDYASI & EKRAN GÖRÜNTÜLERİ (2026-12-15 17:45, CANLI):**
   - **Migration `026_vitrin_medya.sql` (UYGULANDI):** Herkese açık (`public = true`, 512 KB, `image/*`) tek **`vitrin`** Storage kovası ve kendi klasörüne (`<uid>/...`) yazma/güncelleme/silme RLS politikaları. `simge_ekle` ve `uygulama_ekle` yol doğrulaması `<uid>/simge/...`, `ornek_gorsel_ekle` sıkı `<uid>/ornek/...` doğrulaması (eski `kanitlar` yollarıyla geriye dönük uyumlu). `imece_vitrin()` dönüşüne `ornek_gorseller text[]` eklendi (anon ziyaretçiler de görür).
   - **Gemini kanıt kontrolü (`supabase/functions/kanit_kontrol/index.ts`, v5, `verify_jwt=false`, DEPLOY EDİLDİ):** Örnek görselleri indirirken önce `vitrin`, yoksa eski `kanitlar` kovasını dener (tam geriye dönük uyumlu).
   - **Ön yüz (`src/erkam.js`, `src/itiraz_page.js`, `build.py` → `site/imece.html`, `site/itiraz.html`):**
     - `Erkam.vitrinUrl(p)` eklendi, `Erkam.simgeUrl(p)` `vitrin` kovasına yönlendirildi; itiraz ekranında kıdemliler için `ornekImg` `vitrinUrl` yedeği eklendi.
     - Uygulama ekleme 2. adımında simge (`<uid>/simge/...`) ve 2–4 örnek ekran (`<uid>/ornek/...`) artık `vitrin` kovasına yükleniyor.
     - Detay çekmecesi: üstte logo + ad + geliştirici (boş kategori için sarkan `·` temizlendi) + kayıt durumu; hemen altında **"Uygulamadan ekran görüntüleri"** (`App screenshots`) yatay kaydırılabilir telefon çerçeveli şerit; dokununca/tıklayınca büyüyen sade ışık kutusu (`#shot-lb`, ileri/geri okları, Esc + ok tuşları, "Yeni sekmede aç ↗").
   - **Erkam (`com.mitturkeyhack.erkam`):** Logo (`vitrin/3fdcd9d1-.../simge/erkam-simge.png`) ve 3 gerçek telefon ekran görüntüsü (`vitrin/3fdcd9d1-.../ornek/9f753fe8-...-1..3.webp`) `vitrin` kovasına kopyalanıp `apps` kaydına bağlandı (`simgeler`'deki eski kopya silindi, `ornek_yukle_gecici` tekrar 404 + `verify_jwt=true` yapıldı).
   - **Playwright (1440px + 375px):** Canlı vitrin + çekmece logosu + 3 gerçek ekran görüntüsü (`720×1560`), ışık kutusu gezinme + Esc, TR/EN zorunlu logo uyarısı, Step 2 `vitrin` yüklemesi, Testlerim, Geliştirici paneli, Hesabım — sıfır hata, sıfır yatay taşma.
7. **1 GB STORAGE KOTA KURALI & OTOMATİK TEMİZLİK (2026-12-15 17:50, CANLI):**
   - **Migration `027_storage_kota_ve_temizlik.sql` (UYGULANDI):** `vitrin` kovası sert sınırları **`file_size_limit = 153600` (150 KB)** ve `allowed_mime_types = ['image/webp','image/png','image/jpeg']` olarak sıkılaştırıldı; boş kalan eski `simgeler` kovası ve politikaları tamamen silindi. `tests.bitti_at` sütunu + `trg_tests_bitti_at` tetikleyicisi (`bitti`/`kapandi`/`iptal` geçişinde otomatik dolar) eklendi. Yalnız `service_role` yetkili `vitrin_boyutu()` ve `vitrin_temizlik_adaylari()` RPC'leri eklendi.
   - **Günlük rapor & temizlik (`supabase/functions/gunluk_rapor/index.ts`, v6, `verify_jwt=false`, DEPLOY EDİLDİ):** Her sabah 07:00 temizliğinde test `bitti`/`kapandi` olduktan **7 gün sonra** `vitrin` (ve varsa eski `kanitlar`) kovasındaki `ornek_gorseller`, **30 gün sonra** ise `simge` dosyası Storage'dan silinip DB sütunu temizleniyor; günlük özet e-postasında `Depolama: X MB / 1024 MB (vitrin: Y KB)` satırı gösteriliyor.
   - **İstemci sıkıştırma (`build.py` → `site/imece.html`):** Simge tarayıcıda **192×192 kare WebP ≤ 25 KB** (`kucultSimge`), 2–4 örnek ekran **max 540px genişlik WebP q=0.72 ≤ 70 KB/görsel** (`kucultOrnek`) sıkıştırılıp doğrudan `vitrin` kovasına yükleniyor (çift kopya yok).
   - **Erkam tek kopya + temizlik:** `site/img/erkam-simge.png` → `vitrin/3fdcd9d1-.../simge/erkam-simge.webp` (**1.8 KB**, 192×192); 3 yeni Erkam ekran görüntüsü → `vitrin/3fdcd9d1-.../ornek/21108877-...-{1,2,3}.webp` (**13.7 + 17.5 + 28.2 KB**, toplam vitrin **60 KB**, tüm Storage **105 KB**). Eski `kanitlar`'daki 3 eski örnek ekran silindi (çift kopya yok). `ornek_yukle_gecici` tekrar 404 + `verify_jwt=true`.
   - **Playwright (1440px + 375px):** 192×192 WebP logo, 3 yeni Erkam ekran görüntüsü (`369×800`, `472×1024`, `472×1024`), ışık kutusu, TR/EN zorunlu logo uyarısı, tarayıcı WebP boyut sınırları (`2.2 KB` simge, `30 KB` ekran), Testlerim/Geliştirici/Hesabım — sıfır hata, sıfır yatay taşma.

SIRADAKİ İŞLER (sırayla):
1. Erkam uygulaması İmece'de (kayıt aşaması) — testçi toplanmasını izle.
2. INSTAGRAM (`@erkam.app`): şimdilik Meta Business Suite ücretsiz otomatik yanıtlar (kullanıcı ayarlar). Graph API otomasyonu EN SON (Meta uygulama incelemesi gerekir).
3. Kalan küçükler: `sahiplik_kontrol` SSRF filtresi; `_kayit_sirasi` kilit; Supabase panelinden `sa_test` + `ornek_yukle_gecici` fonksiyonlarını sil; 2 yetim Storage dosyası (`kanitlar`); indekssiz FK'ler (advisor); gerçek Turnstile ile e-posta girişini telefondan dene; geliştirici ANALİTİK tasarımı (kullanıcıda, en son); alan adı alınınca (aşağıdaki 1. madde).
Not: Gemini zaman zaman 503 (yoğun) — `kanit_kontrol` yedek modelleri dener, 6 kez yeniden dener, olmazsa geliştirici/24 saat onayına kalır. Bu normal.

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

## YENİ OTURUM BURADAN (2026-12-14 gece)
- İşler `faz1` dalında (main'e gitmedi, yayın değişmedi). Önce: `git fetch origin faz1 && git checkout faz1`.
- Faz 1 altyapısı TAMAM: Supabase erkam-web (şema + kurallar + pg_cron), Google girişi (üretimde), SMTP (Gmail).
- YAPILDI (bu oturum, site tarafı 1. kısım):
  - `src/vendor/supabase.js` (supabase-js 2.120 UMD, kendi sunucumuzdan; CSP script-src 'self' kalsın diye CDN yok).
  - `src/erkam.js`: `window.Erkam` — istemci (publishable anahtar), `google()`, `magic(email)`, `signOut()`, `rpc()`, `onChange(f)` (user + profiles satırı).
  - Ana sayfa: giriş penceresi gerçek (Google + sihirli bağlantı, hata kutusu `lgErr`), oturum açıkken hesap menüsü, `?giris=1` pencereyi açar.
  - `hesap.html` (build_account): ad, e-posta, puan, İmece testlerim (test_members), bildirim anahtarı → profil_guncelle(hatirlatma), çıkış, veri indir/sil → mailto.
    Oturum yoksa index.html?giris=1'e gider. Teklif bölümü teklif yoksa gizli (teklifler hâlâ e-postayla).
  - vercel.json CSP: connect-src'ye supabase https+wss, img-src'ye blob: ve googleusercontent eklendi.
  - Sahte oturumla Playwright'ta denendi, konsol hatası yok. Gerçek girişle henüz DENENMEDİ (önizleme dağıtımında denenmeli; Supabase yönlendirme izinlerine önizleme adresi eklenmeli).
- UYGULANDI (2026-12-14): `supabase/migrations/003_site_vitrin_storage.sql` (imece_vitrin() + `kanitlar` Storage kovası/RLS + sahibe yonetici rolü) .
- YAPILDI (2. kısım): Önizleme https://erkam-web-git-faz1-mitturkeyhack.vercel.app (Vercel korumalı; Supabase yönlendirme izinlerine eklendi). Google girişi gerçek hesapla denendi, çalışıyor.
  - 004_sahiplik.sql UYGULANDI: apps.gizlilik_link, yeni uygulama_ekle(p_ad,p_package,p_opt_in_link,p_gizlilik_link,p_gunluk_soru) → (test,app,kod); onaysız eski taslak silinir;
    vitrin + teste_katil yalnız sahiplik_onay uygulamalar. Edge Function `sahiplik_kontrol` (gizlilik sayfası / Play sayfasında kodu arar, onaylar; CORS: canlı + önizleme adresi).
  - imece.html artık design/Imece.dc.html'den derleniyor (build_imece): vitrin=imece_vitrin(), Katıl=teste_katil, Uygulama ekle 4 adım (2. adımda uygulama_ekle, 3. adımda sahiplik_kontrol),
    Testlerim = kendi test_members + proofs, kanıt = WebP ≤150KB + sha256 + 8x8 aHash → Storage kanitlar/<uid>/<test>/... → kanit_gonder. Benim uygulamam paneli gerçek kayıt sayısı.
    Örnek bölümler gizlendi (bekleyen "Hesap Defteri", Fer özeti, testçi adları, kategoriler, Erkam vitrini).
  - mini.js: disabled/checked/hidden="{{x}}" false ise yazılmıyor (önceden "false" yazıp kilitliyordu).
- DENEME (2026-12-14 22:10, önizleme) BAŞARILI: erkamsocialmedya hesabıyla Erkam (com.mitturkeyhack.erkam) eklendi → kod ERKAM-AEEE →
  sahiplik_kontrol kod yokken doğru reddetti → sahiplik ELLE onaylandı (SQL, kullanıcı onayıyla) → "Erkam vitrinde". Çıkış → sadullahakca400 hesabıyla giriş →
  vitrinde Erkam 0/15 → Kayıt ol → "Kaydoldun" (1/15). Kanıt yükleme denenmedi (test 15 kişide başlar).
  Gerçek veride şimdi: Erkam uygulaması + testi (kayit), 1 üye (Sadullah). Gerekirse silinir.
- KARAR (kullanıcı, 22:04): Kapalı test uygulamalarının Play sayfası herkese açık değil, sunucu okuyamaz. Kodu Play Console'a/ gizlilik sayfasına yapıştırmak + EKRAN GÖRÜNTÜSÜ yükleme
  seçeneği eklenecek: sahiplik_kontrol kodu bulamazsa "Ekran görüntüsü yükle" → yönetici elle onaylar (Yönetim paneline "sahiplik bekleyenler" listesi). Tasarımı canvas'ta yapılıp onaylanacak.
- YAPILDI (22:25, tasarım onaylı: canvas ImeceSahiplik.dc.html, design/ kopyası): sahiplik 3 yol. 005 UYGULANDI (apps.sahiplik_yontem/gorsel/okunan/bekliyor/tarih,
  sahiplik_gorsel_gonder, sahiplik_kuyrugu, sahiplik_karar — yalnız yonetici). sahiplik_kontrol v2: yontem sayfa|play|gorsel. play = Play Developer Reporting apps:search,
  gorsel = Cloud Vision OCR (kod+paket okunursa otomatik onay, yoksa kuyruk). İkisi de Supabase secret GOOGLE_SA_JSON ister — HENÜZ YOK (play "birkaç gün içinde" der, gorsel kuyruğa düşer).
  Site: imece 3. adım 3 sekme (src/imece_s3.html), yonetim.html = sahiplik kuyruğu (noindex). Önizlemede denendi (Deneme uygulaması silindi).
  YAPILDI (22:30): Play Developer Reporting API + Cloud Vision API etkin; hizmet hesabı imece-robot@erkam-web.iam.gserviceaccount.com (rol yok) açıldı, sitede yazıyor.
  YAPILDI (22:35): kullanıcı GOOGLE_SA_JSON'u koydu. Robot, Play Console'a ERKAM için salt okunur davet edildi. Deneme: Play apps:search com.mitturkeyhack.erkam'ı GÖRÜYOR (play yolu çalışıyor).
  Vision: 'billing disabled' (403) — ödeme hesabı bağlanmadan OCR çalışmaz; o zamana kadar ekran görüntüleri yönetici kuyruğuna düşer. Geçici sa_test fonksiyonu 404 dönen boş koda çevrildi (panelden silinebilir). Eski not: Google Cloud erkam-web projesinde hizmet hesabı + Play Developer Reporting API + Cloud Vision API aç, anahtarı kullanıcı Supabase secrets'a GOOGLE_SA_JSON olarak yapıştırır;
  robot e-postasını sitedeki v.robot'a yaz. Kuyruk e-posta bildirimi yok (yalnız notifications tablosu).
- YAPILDI (22:45): Google Grubu erkam-imece@googlegroups.com (herkes katılır, yalnız sahip yazar) açıldı; Erkam Play kapalı testine eklendi (eski erkam-testcler de duruyor).
  Sitede "Gruba katıl" gerçek bağlantı, 2. adımda grup adresi yazıyor. Kanıt otomatik onayı 24 saat (006 + Imece/Yasal/Yonetim metinleri, canvas da).
  007 UYGULANDI: proofs.supheli (farklı hesaptan aynı sha256/phash → şüpheli, oto_onay atlar, yöneticiye bildirim), yeni hesap ilk 7 gün en fazla 2 teste,
  güven < 50 yeni teste giremez (test_members tetikleyicisi). Cihaz/IP toplama YAPILMADI (KVKK metni gerekir; kullanıcıya sorulacak).
  ONAYLANDI + KODLANDI (22:55): canvas ImeceSira.dc.html. 008 UYGULANDI: system_settings.kayit_limiti (varsayılan 20, 0=sınırsız), profiles.bekleme
  (yeni profil sınır doluysa sıraya; yönetici de sayılır), kayit_durumu(), kayit_ozet(), kayit_limiti_ayarla(n) (yalnız yonetici; sıradakileri kayıt sırasıyla alır,
  notifications 'kayit_acildi'), sıradakiler teste katılamaz/uygulama ekleyemez (tetikleyiciler). Site: sira.html (TR/EN, noindex), imece.html bekleme → sira.html,
  yonetim.html üstte "Kayıt sınırı" kartı. E-POSTA YOK: metinler "Telegram'dan duyuracağız / sayfa seni alır" diye değiştirildi (tasarımda e-posta yazıyordu).
- YAPILDI (2026-12-15 00:45): Yönetim sayfası (ESKİ, 015'te yonetim.html oldu) GİZLİ adreste: site/panel-ef5d4e043699.html (build.py ADMIN sabiti; yonetim.html silindi; hiçbir yerde bağlantı yok,
  noindex; veriler zaten yalnız rol=yonetici'ye açık). 009 UYGULANDI: aynı cihaz/ağ kontrolü — KİMSEYİ ENGELLEMEZ, yalnız yöneticiye: cihaz_izleri (tarayıcı localStorage
  'erkam-cihaz' rastgele kimlik + IP /24|/64 ağının tuzlu sha256 özeti; ham IP yok; 30 gün sonra pg_cron 'imece-cihaz-temizle' siler), cihaz_bildir() (erkam.js girişte çağırır),
  supheler tablosu (ayni_cihaz / ayni_ag / ayni_kanit), supheli_listesi() (ad + e-posta görünür) + supheli_bakildi(). Panelde "Şüpheliler" kartı. KVKK metnine (TR/EN, canvas da) eklendi.
- Google Grubu erkam-imece: üye listesi ve e-postaları YALNIZ grup sahibi görür (2026-12-15).
- YAPILDI (2026-12-15 00:55) 010+011 UYGULANDI: kanıt OTOMATİK KONTROL (proofs_oto_kontrol): şüpheli değil + ekran_saati o test gününe ait (İstanbul) → anında 'oto_onay' (+1);
  şüpheli → panelde "Kanıtı onayla/Reddet" (kanit_karar yönetici de yapabilir); diğerleri geliştirici/24 saat. Yasal kural metni (TR/EN, canvas) güncellendi.
  Site hataları: erkam.js window error/unhandledrejection → hata_bildir() (anon da; dakikada 20, aynı hata saatte 1) → panelde "Site hataları" + Temizle.
  Edge Function gunluk_rapor (verify_jwt false, x-cron-anahtar = system_settings.cron_anahtar), pg_cron 'imece-gunluk-rapor' 04:00 UTC = 07:00 TR (pg_net):
  onaylı kanıt + karara bağlanmış sahiplik görüntülerini Storage'dan siler (1 GB), yöneticiye özet e-posta. E-POSTA İÇİN secret SMTP_PASS (Gmail uygulama şifresi) GEREKİR — yoksa yalnız temizlik. Elle deneme 200 döndü.
- (01:00) SMTP_PASS kondu, günlük rapor e-postası gönderildi (eposta:true). 012: DB saat dilimi Europe/Istanbul (current_date doğru gün).
  KANIT DENEMESİ SÜRÜYOR: 14 sahte kullanıcı deneme01..14@erkam.invalid (auth.users) Erkam testine teste_katil ile girdi → test 'suruyor', baslangic 2026-12-15,
  erkamsocialmedya puanı -225 (DENEME). Sadullah (sadullahakca400) aktif. GERİ ALMA: sahte kullanıcıları sil (cascade), testi kayit/baslangic null yap,
  Sadullah'ı 'kayitli', sahibe +225 ve ilgili puan_hareketleri/notifications sil, Sadullah'ın puan hareketlerini/proof'unu sil.
  (ONAYLANDI + KODLANDI 2026-12-15) canvas ImeceEpostalar.dc.html (7 e-posta şablonu: hoş geldin/sıra geldi, vitrinde, test başladı testçi+geliştirici, kanıt onaylanmadı, test bitti, testten çıkarıldın).
- YAPILDI (2026-12-15 02:10): Google Cloud ödeme hesabı açılmadı (TR'de 1.500 TL ön ödeme istiyor, kullanıcı istemedi) → Cloud Vision YOK.
  Yerine Gemini API (ücretsiz kota, secret GEMINI_API_KEY, model env GEMINI_MODEL varsayılan gemini-flash-latest). 013 UYGULANDI: proofs.ai_sonuc/ai_at,
  eski "ekran saati o güne aitse anında onay" kuralı KALDIRILDI; kanıt gelince tetikleyici pg_net ile Edge Function kanit_kontrol'ü çağırır (x-cron-anahtar):
  Gemini telefon ekranı mı / uygulama açık mı / okunan tarih / düzenleme izi → onay (+1) | supheli (supheler 'ai_supheli', panelde) | belirsiz (geliştirici/24 saat).
  Gemini yoksa/kota dolarsa eski akış. sahiplik_kontrol v6: görsel yolu Gemini ile okur. Anahtar denemesi 200. GERÇEK KANITLA HENÜZ DENENMEDİ.
  YAPILDI: KVKK (TR/EN) Gemini cümlesi + İmece kural metni güncellendi (canvas da).
  014 UYGULANDI: apps.ornek_gorseller (geliştiricinin uygulama içi örnek ekranları, 2-4 adet, 1. adımdaki tasarımdaki "Ekran görüntüleri en az 2" alanı artık gerçek),
  ornek_gorsel_ekle RPC, Storage kanitlar/<uid>/ornek/. kanit_kontrol v2: kanıtı örneklerle karşılaştırır (orneklerle_uyumlu hayir → şüpheli).
  Erkam uygulamasına 3 örnek görsel eklendi (kullanıcının telefon ekranları; geçici ornek_yukle_gecici fonksiyonu ile, sonra 404 yapıldı, panelden silinebilir).
  Birden çok hesaptan Gemini anahtarı ile kota aşma YAPILMAYACAK (Google kuralı).
- YAPILDI (02:40) 015 UYGULANDI: Yönetim paneli artık site/yonetim.html (gizli panel-ef5d… adresi KALDIRILDI); Hesabım'da yalnız rol=yonetici'ye "Yönetim paneli" düğmesi.
  Kapı: yonetici_sifre (bcrypt), yonetici_cihazlar (localStorage 'erkam-yonetici' rastgele anahtar, DB'de sha256), yonetici_oturumlar (JWT session_id).
  İlk giriş şifre oluştur → cihaz güvenli; yeni cihazda bir kez şifre (15 dk'da 5 deneme). TÜM yönetici RPC'leri + Storage yönetici okuması _yonetici_oturum() ister (sunucu tarafı).
  Panelde "Güvenli cihazlarım" kartı (kaldır). Şifre unutulursa: delete from yonetici_sifre where uye=… (kullanıcı onayıyla). IP ile değil cihaz anahtarıyla (mobil IP değişir).
- (02:45) Hesabım'da "Yönetim paneli" düğmesi puan kartına taşındı. imece.html hatası düzeltildi (örnek ekranlar sc-for each= → list=; mini.js:70 TypeError).
  YARIN BURADAN: kullanıcı yönetim paneline girip şifre oluşturacak → Şüpheliler kartında ai_supheli kanıtı (proof 44dc02f7…) görünmeli → sonra deneme verisini geri al
  (yukarıdaki GERİ ALMA notu + bu kanıt). Panelde eski "Site hataları" kaydını Temizle.
- PLAN (kullanıcı, 2026-12-15 02:45) EN SON İŞ — "profesyonel panel görünümü": kullanıcı 6 Instagram videosu gösterdi (Glassy Sidebar V12, Liquid login animasyonu,
  SaaS revenue analytics / cohort tablosu, Dashboard V15 açık pastel, Admin Dashboard V2 cam efektli, Dashboard V22 yeşil-beyaz kartlı). Yalnız ŞABLON/ilham; kopya değil.
  Uygulanacak yerler: testçi ekranı (Testlerim), geliştirici paneli (+ analitik), yönetim paneli, giriş penceresi. Yaklaşım: sol kenar çubuğu (açılır/kapanır),
  üstte özet kartları (puan, süren test, kanıt), grafik + çizelge (14 gün x 15 testçi ısı haritası = cohort tablosu gibi), cam/blur kartlar, yumuşak geçiş animasyonları,
  koyu + açık tema. Erkam renkleri (#10B981 yeşil, #0A1220 lacivert) korunur. ÖNCE canvas'ta tasarım → onay → kod.
  KULLANICI ÖZELLİKLE İSTEDİ: grafikler ve analitik ÇOK İYİ olmalı. Öneri: günlük kanıt oranı çizgi grafiği (onaylı/bekleyen/eksik), testçi tutma eğrisi (14 gün),
  kohort ısı haritası, Gemini karar dağılımı (onay/şüpheli/belirsiz), en aktif testçiler, geri bildirim sayısı, geliştiriciye "Google'a başvuruya hazır mısın" ilerleme halkası.
  Gerçek veriden (RPC), etkileşimli (üzerine gelince değer), mobilde de okunur; tasarımdan önce dataviz kurallarına bak.
- RAKİP (2026-12-15): Destek Hub (destekhub.net) — ÜCRETLİ (paket ~500 TL), 12 SANAL Android cihaz 14 gün her gün ~3 dk uygulamayı açar. Bizim farkımız: ücretsiz, GERÇEK insan,
  geri bildirim, yedekli 15 kişi (sanal cihaz/ücretli testçi Google'ca reddedilme riski taşır). Onlardan alınacak: ana sayfada "Google'ın şartı 12 kişi / 14 gün" açıklama kartı,
  "4 adımda" anlatım şeridi, 1–14 gün takvim çizelgesi (bugün vurgulu), Play Console adım adım rehber (test bağlantısı web/Android kopyala), temiz panel önizlemesi.
- KARAR (kullanıcı, 2026-12-15 02:50): ANA SAYFA YENİDEN SIRALANACAK — İmece (testçi ol / uygulamanı test ettir) EN ÜSTE, "Uygulama atölyesi" (ısmarlama uygulama) aşağıya.
  Yeni, gelişmiş renkli tema ile canvas'ta Main tasarımı yeniden çizilecek (rakip analizindeki 12/14 kartı, 4 adım şeridi, panel önizlemesi, "neden gerçek insan" bölümü dahil) → onay → kod.
- YAPILDI (2026-12-15 11:30): AnaSayfaYeni.dc.html ONAYLANDI ("güzel beğendim") → index.html'de nav altına kayan vitrin (4 slayt, 6 sn) + "Dört adımda" eklendi (build_home);
  eski atölye hero'su (id=top) ve diğer bölümler aşağıda kaldı. Vitrin + Dört adım TR/EN (12:30). giris.html ve gelistirici.html henüz yalnız TR. Mobil/masaüstü Playwright ekran görüntüsü temiz.
- YAPILDI (2026-12-15 11:40): DENEME VERİSİ TEMİZLENDİ (14 sahte kullanıcı, -225, deneme kanıtları; Erkam testi tekrar 'kayit', 1 üye Sadullah). Yönetici şifresi oluşturuldu (1 güvenli cihaz).
  E-POSTALAR (tasarım onaylı): 016 UYGULANDI eposta_kuyrugu + tetikleyiciler (hos_geldin: profil açılınca/sıra gelince; vitrinde: sahiplik_onay; test_basladi_testci/_gelistirici; test_bitti;
  kanit_red; cikarildin) + pg_cron 'imece-eposta' 2 dk → Edge Function eposta_gonder (Gmail SMTP, HTML + düz metin, dil profiles.dil tr/en, hatirlatma=false ise hos_geldin dışı atlanır,
  .invalid adresler atlanır, 3 denemede 'hata'). Deneme e-postası (test_basladi_gelistirici) erkamsocialmedya'ya GÖNDERİLDİ. Butonlar SITE_URL (varsayılan canlı adres) → alan adı gelince secret SITE_URL.
- YAPILDI (2026-12-15 12:10): Tasarımlar ONAYLANDI: GelistiriciPanel.dc.html (yorum "güzel") + GirisYeni.dc.html (akışkan giriş, "onay verdim").
  017 UYGULANDI gelistirici_paneli() (kendi testleri: üyeler ilk ad + durum, kanıtlar). site/gelistirici.html (build_dev, noindex): özet kartları, günlük kanıt çizgi grafiği (yüklenen kanıt, 12 sınır çizgisi),
  Google'a hazır halkası (testçi/gün/geri bildirim), testçi×gün ısı haritası, ONAY KUYRUĞU (kanit_karar; imzalı görsel), telefonda kenar çubuğu üstte. Bağlantılar: Hesabım + İmece "Benim uygulamalarım".
  Sahte veriyle Playwright: hata yok.
  GİRİŞ: site/giris.html (build_login + src/giris_page.js) GirisYeni'den; Google + e-posta bağlantısı, giriş yapmışsa hesap.html'e (ya da ?sonra=x.html). Tüm 'index.html?giris=1' → giris.html;
  ana sayfadaki eski giriş penceresi açılmak yerine giris.html'e gider. Telefonda yeşil başlık üstte, kayma kapalı. Masaüstü+telefon Playwright temiz.
- TURNSTILE (2026-12-15 12:05): Cloudflare hesabı (erkamsocialmedya, Google ile) + widget "Erkam" (Managed; hostlar erkam-web.vercel.app + önizleme; alan adı gelince ekle).
  Site key 0x4AAAAAAGwkqILIKXhvULoL (giris_page.js). Secret Supabase Auth > Attack Protection > CAPTCHA (Turnstile) — KULLANICI YAPIŞTIRDI, KAYDEDİLDİ (12:10). E-postayla giriş denemesi henüz yapılmadı.
  'Prevent use of leaked passwords' KAPALI kalır (Pro özelliği; sitede şifre yok, gerek yok). Ana sayfadaki eski e-posta giriş kutusu captcha göndermez (giriş butonları zaten giris.html'e gider). erkam.js magic(email, captcha) captchaToken gönderir.
  CSP: script/frame/connect-src challenges.cloudflare.com. Google OAuth captcha'dan etkilenmez.
- YAPILDI (12:25): Giriş sayfası TAM EKRAN (kart yok, 100vh; toplar kart yüzdesine göre konumlanır; formlar geniş ekranda ortalı). Canvas GirisYeni de güncellendi.
  E-POSTA DİLİ: 018 UYGULANDI profiles.dil varsayılan 'en' + dil_secildi; profil_dil(p_dil) RPC. erkam.js: girişte sitede seçili TR/EN (localStorage erkam-lang) ya da ilk girişte
  tarayıcı dili (tr → tr, diğerleri en) profile yazılır; site dil düğmesi değişince profil de güncellenir. eposta_gonder v2: kuyruğu 1 dk bekletir (ilk girişte dil yazılsın), dil yoksa İngilizce.
  Mevcut 2 hesap Türkçe kaldı (dil_secildi=true).
- YAPILDI (12:45) İTİRAZ (tasarım ImeceItiraz.dc.html onaylı): 019 UYGULANDI itirazlar + itiraz_oylari; itiraz_et (red kanıt, 72 saat içinde, testte en fazla 2, isteğe ek görsel),
  itirazlarim, itiraz_kuyrugu (yalnız rol=kidemli; kendi/aynı test/kendi uygulaması hariç), itiraz_oy (2 aynı oy → karar), kidemli_ozet, itiraz_yonetici_listesi + itiraz_karar (yönetici),
  pg_cron 'imece-itiraz-sure' 48 saat → 'yonetici'. Haklı → _kanit_onayla (+1); oy uyumu güven +2/-1. Kıdemli terfi: test 'bitirdi' + güven>=80. Storage politikası _itiraz_gorsel.
  Site: itiraz.html (build_itiraz + src/itiraz_page.js; sol testçi, sağ kıdemli), Hesabım'da "İtirazlar" düğmesi, yönetim panelinde "Karar bekleyen itirazlar" kartı. Sahte veriyle Playwright temiz.
  YAPILDI (2026-12-15 13:00): eposta_gonder v3 deploy (kanit_red → /itiraz.html, geliştirici e-postaları → /gelistirici.html); gunluk_rapor v4 panel bağlantısı yonetim.html.
  giris.html + gelistirici.html + itiraz.html TR/EN (localStorage erkam-lang). itiraz: çizimden sonra metin çevirisi (IT_EN sözlüğü; mini.js artık her çizimden sonra componentDidUpdate çağırır).
- DENEME (2026-12-15 13:00) 14 GÜN SİMÜLASYONU BAŞARILI, SONRA TEMİZLENDİ: 14 sahte + 2 sahte kıdemli; Gemini yanlış uygulamayı şüpheli buldu, geliştirici reddetti,
  itiraz → 2 kıdemli "ret doğru" → haksız. 14 gün: Sadullah 14 puan + geri bildirim bonusu = 15, kıdemli oldu; 3 gün kaçıran 8. gün çıktı, yedek aktif oldu; test 15. gün 'bitti'.
  Geliştirici -225'te kalır (borç yalnız başkasını test ederek kapanır — model böyle).
  BULUNAN/DÜZELTİLEN: (1) reddedilen kanıttan sonra aynı gün yeniden yükleme engelliydi → 021 kısmi unique; gunluk_isler red kanıtı saymıyor.
  (2) Gemini 503 / pg_net DNS zaman aşımı → kanıt sonsuza dek beklerdi: kanit_kontrol v3 yedek modeller (flash-lite, 2.5-flash), 020 pg_cron 'imece-kanit-tekrar' 5 dk, 6 deneme; sonra geliştirici/24 saat.
  (3) Hatalı form girişlerinde ham İngilizce veritabanı hatası çıkıyordu → erkam.js msg() TR/EN anlaşılır mesajlar (paket adı, Play bağlantısı, gizlilik bağlantısı, ad).
- DIŞ İNCELEME (2026-12-15 13:20, Antigravity/Gemini raporları) DÜZELTİLDİ: 022 (yukarıdaki dosyada özet; system_settings artık gizli, cron_anahtar+tuz YENİLENDİ),
  e-postalar "yarın başlıyor" (eposta_gonder v4; başlangıç = 15. kişiden sonraki gün).
  Giriş: mini.js data-static (Turnstile kutusu çizimde silinmez), Turnstile iki ayrı token/widget, Enter ile gönderme, form değişince mesaj temizlenir,
  ?sonra= temiz adres (/imece) + korumalı sayfalar geldikleri sayfayı gönderir, pageshow'da kilit açılır, 'Gönderiliyor…', bağlantı "bu cihazda aç" notu,
  html lang/title dile göre, EN yasal cümle noktalı, logo ana sayfaya gider, TR/EN hap çerçeve, kapalı form visibility:hidden, aria-label, focus-visible,
  yasal bağlantılar yeni sekme, tablet kırılımı 920px, hesap oluştur'da Google SVG + "ya da".
  KALAN (orta): sahiplik_kontrol SSRF filtresi (172.16/12, 0.0.0.0, IPv6 yerel, yönlendirme elle), _kayit_sirasi kilit, sa_test/ornek_yukle_gecici sil (panel),
  2 yetim Storage dosyası, indekssiz FK'ler, giriş ekranında shouldCreateUser ayrımı (bilerek tek akış).
- PLAN (kullanıcı): geliştiriciler için ayrı ANALİTİK tasarımı var elinde — EN SON eklenecek (her şey bitince).
- SIRADAKİ: kanıt yüklemeyi denemek için SQL ile 15 kişilik deneme (geri alınarak). Katıl adımındaki "Google Grubu" düğmesi hâlâ sahte (grup adresi gerekli).
  Geliştiricinin kanıt onay ekranı (kanit_karar) tasarımda yok → Yönetim/Testlerim'e eklenmeli. Sonra Turnstile (Cloudflare hesabı + site key), itiraz oylaması,
  Google onay ekranında supabase.co yerine "Erkam" görünmesi (Google marka doğrulaması ücretsiz; özel alan adı Supabase'de ücretli).
- Not: Hesap tasarımında eski "emanet" ifadesi koddan "X puan kazandın" diye değiştirildi; tasarım canvas'ında da düzeltilmeli.
- Yayından önce kullanıcıya göster; main'e birleştirme/yayın ancak "yayınla" deyince.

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
3. (2026-12-14) Puan modeli tasarımı ONAYLANDI (Imece.dc.html + Yasal İmece kuralları; canvas sürüm 1797265639-3b1b; emanet yok, onaylı gün +1 hemen, bonus +1, 3 gün kaçıran kazandığını korur/güveni düşer).
   Supabase: YENİ proje `erkam-web` (id wpdktslokvltfvzffifn, eu-central-1; "erkam" projesi sosyal ağ uygulamasına ait, karıştırma).
   Uygulandı: supabase/migrations/001_imece_cekirdek.sql — tablolar + RLS (yalnız okuma) + fonksiyonlar: uygulama_ekle, teste_katil (FOR UPDATE kilitli,
   15. kişide test başlar, geliştirici -225), testten_ayril, kanit_gonder, kanit_karar, oto_onay (48 saat), imece_sayac(), profil_guncelle, yeni kullanıcıya profil tetikleyicisi.
   Akış SQL ile denendi (geri alındı): -225 borç, 12 aktif + 3 yedek, onay +1, borçluyken 2. uygulama engelli.
   002_kurallar_hiz_siniri.sql uygulandı: rate_limits + _hiz_siniri (her işlemde dakikada 30), geri_bildirim_gonder (bonus), testi_birak
   (kayıtta 10 gün sonra iptal; süren testte: kapandi, geliştirici test_acabilir=false, güven -30, aktif testçilere 15'e tamamlanır),
   gunluk_isler (3 gün kaçıran → cikti, güven -10, sıradaki yedek aktif; 14. günde bitti + bonus, artan yedekler serbest).
   pg_cron: imece-gunluk 21:30 UTC (00:30 İstanbul), imece-oto-onay saatte bir. SQL ile denendi (geri alındı), hepsi doğru.
   Eksik: itiraz oylaması (3 kıdemli, 48 saat), Storage (kanıt görselleri), Play link kontrolü + hatırlatma e-postası (Edge Function),
   Auth (2026-12-14): Google Cloud projesi `erkam-web` (erkamsocialmedya@gmail.com hesabında; Chrome'da authuser=2), OAuth onay ekranı "Erkam" (Harici, ÜRETİMDE — yayınlandı;
   marka: ana sayfa, /yasal#kvkk, /yasal#kosul), Web istemcisi: kaynak https://erkam-web.vercel.app, yönlendirme
   https://wpdktslokvltfvzffifn.supabase.co/auth/v1/callback. Supabase'de Google ETKİN (ID/secret'ı kullanıcı yapıştırdı), Site URL https://erkam-web.vercel.app,
   yönlendirme izni https://erkam-web.vercel.app/** (alan adı gelince ikisini de ekle). Özel SMTP KURULDU: smtp.gmail.com:465, gönderen "Erkam" <erkamsocialmedya@gmail.com>, Gmail uygulama şifresi (kullanıcı girdi). Test sihirli bağlantı 200 döndü, sonra site tarafı (Hesabım, İmece sayfaları). Henüz commit/push YOK.
4. Yayın öncesi kontrol listesi (Instagram 20 madde + güvenlik, 2026-12-14 değerlendirildi):
   VAR: gizlilik/KVKK, koşullar, çerez onayı, CTA, mobil, sitemap, robots, 404, favicon, og:image, SSS, güvenlik başlıkları (CSP, HSTS).
   YAPILDI (yerel): canonical + og:url + twitter kartı (build.py SITE sabiti; alan adı gelince orayı + sitemap/robots/llms.txt değiştir), static/llms.txt.
   alt="" olanlar yalnız ad yanında duran logo/simgeler (süs, doğru); fotoğrafların alt metni var.
   EKSİK: analytics (çerezsiz Vercel Web Analytics — CSP'ye izin gerekir), kırık link + Lighthouse hız taraması (yayın sonrası), teklif formu (mailto → edge function).
   Gizli anahtar: .env .gitignore'da, .env.example eklendi. service_role / SMTP / Turnstile secret yalnız Supabase Edge Function secrets'ta.
   Hız sınırı: statik site Vercel CDN'de; Supabase Auth kendi sınırları + Turnstile; RPC'lere kullanıcı başına sınır (rate_limits tablosu) eklenecek; Cloudflare ancak alan adı alınınca düşünülür.
5. Eski site mitturkeyhack.github.io/Erkam/site kapatılabilir (Erkam deposu docs/site). Numara eski commit geçmişinde duruyor; temizlemek için kullanıcının onayı gerekir (geçmiş yeniden yazılır).
