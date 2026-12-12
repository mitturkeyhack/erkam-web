# Erkam web sitesi

Erkam uygulama atölyesinin sitesi: ana sayfa, uygulamalar, yasal metinler ve İmece tanıtım sayfası.

## Klasörler
- `design/` — Claude Design'daki tasarım dosyaları (.dc.html). Sitenin kaynağı bunlar.
- `src/mini.js` — tasarım şablonlarını tarayıcıda çizen küçük çalışma kodu.
- `static/` — görseller ve elle yazılmış sayfalar (imece.html, robots.txt).
- `site/` — yayına giden hazır site. `build.py` üretir, elle düzenlenmez.

## Siteyi yeniden üretmek
```
python3 build.py design
```

## Yayın
Vercel bu depoyu izler ve `site/` klasörünü yayınlar (ayarlar `vercel.json` içinde).

## İmece grafiği
`static/data/imece.js` grafiğin sayılarını tutar. `ornek: true` iken sitede "Örnek görünüm" yazar. 2. aşamada sayılar Supabase'den okunacak.

## Aşamalar
1. Tanıtım: ana sayfa, uygulamalar, yasal metinler, teklif formu (e-posta ile). ← şu an
2. Google / e-posta ile giriş, Hesabım, Erkam İmece (Supabase).
3. Yönetim paneli ve otomatik işler.
