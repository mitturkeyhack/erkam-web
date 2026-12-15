/* Erkam — Supabase bağlantısı (giriş, oturum, RPC). Yalnız publishable anahtar; service_role ASLA burada olmaz. */
(function () {
  'use strict';
  var URL = 'https://wpdktslokvltfvzffifn.supabase.co';
  var KEY = 'sb_publishable_SHvbkBDWghi6dtX9u6A7gQ_Umra1e89';
  var sb = window.supabase.createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
  var subs = [];
  var cur = { user: null, profile: null, ready: false };

  function emit() { subs.forEach(function (f) { try { f(cur); } catch (e) { console.error(e); } }); }

  async function loadProfile() {
    if (!cur.user) { cur.profile = null; return; }
    var r = await sb.from('profiles').select('*').eq('id', cur.user.id).maybeSingle();
    cur.profile = r.data || null;
  }

  sb.auth.onAuthStateChange(function (_ev, session) {
    var u = session ? session.user : null;
    var changed = (u && u.id) !== (cur.user && cur.user.id);
    cur.user = u;
    if (changed || !cur.ready) {
      // Supabase önerisi: bu geri çağrıda doğrudan await yapma
      setTimeout(async function () { await loadProfile(); cur.ready = true; emit(); if (u) { cihaz(); dil(); } }, 0);
    }
  });

  // E-posta dili: sitede seçilen TR/EN, yoksa ilk girişte tarayıcı dili (Türkçe değilse İngilizce)
  function dil() {
    var p = cur.profile; if (!p) return;
    var secim = null; try { secim = localStorage.getItem('erkam-lang'); } catch (e) {}
    var istenen = secim === 'tr' || secim === 'en' ? secim : (!p.dil_secildi ? (/^tr\b/i.test(navigator.language || '') ? 'tr' : 'en') : null);
    if (istenen && (istenen !== p.dil || !p.dil_secildi)) sb.rpc('profil_dil', { p_dil: istenen }).then(function () { p.dil = istenen; p.dil_secildi = true; }, function () {});
  }
  // Sitede dil değişince (TR/EN düğmesi) profile de yaz
  try { var _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { _set.apply(this, arguments); if (k === 'erkam-lang' && cur.user) setTimeout(dil, 0); }; } catch (e) {}

  // Hile kontrolü için tarayıcıya rastgele bir kimlik (kişisel bilgi içermez). Sunucu yalnız özetini saklar; kimseyi engellemez.
  function cihaz() {
    var id = null;
    try { id = localStorage.getItem('erkam-cihaz'); if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, ''); localStorage.setItem('erkam-cihaz', id); } } catch (e) {}
    if (id) sb.rpc('cihaz_bildir', { p_cihaz: id }).then(function () {}, function () {});
  }

  // Sitede bir hata olursa yöneticinin paneline düşer (kişisel bilgi göndermez)
  function hata(m) {
    try { sb.rpc('hata_bildir', { p_sayfa: location.pathname, p_mesaj: String(m).slice(0, 500), p_tarayici: navigator.userAgent.slice(0, 200) }).then(function () {}, function () {}); } catch (e) {}
  }
  window.addEventListener('error', function (e) { hata((e.message || 'Hata') + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')); });
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; hata('Promise: ' + ((r && (r.message || r.error_description)) || r)); });

  function back() { return location.origin + location.pathname; }
  function msg(e) {
    var m = (e && (e.message || e.error_description)) || String(e);
    var en = false; try { en = localStorage.getItem('erkam-lang') === 'en'; } catch (x) {}
    var T = function (a, b) { return en ? b : a; };
    if (/vitrin_kilitli/.test(m)) return T('Test sürerken logo ve örnek ekranlar değiştirilemez. Test bitince değiştirebilirsin.', 'The icon and screenshots can\'t be changed while the test is running. You can change them after it ends.');
    if (/row-level security|row level security|Unauthorized|403/i.test(m)) return T('Görsel yüklenemedi. Hesap başına en fazla 10 görsel (logo + ekran görüntüleri) saklanabilir; yarım kalan eklemelerin görselleri 2 gün sonra kendiliğinden silinir.', 'The image could not be uploaded. Each account can store up to 10 images (icon + screenshots); images from unfinished submissions are removed automatically after 2 days.');
    if (/rate limit|too many/i.test(m)) return T('Çok sık denedin. Biraz bekleyip tekrar dene.', 'Too many tries. Wait a bit and try again.');
    var K = { apps_ad_check: T('Uygulama adını yaz (2–60 harf).', 'Enter the app name (2–60 characters).'),
      apps_package_name_check: T('Paket adı com.ornek.uygulama biçiminde olmalı.', 'Package name must look like com.example.app.'),
      apps_opt_in_link_check: T('Play test bağlantısı https://play.google.com/apps/testing/... olmalı.', 'The Play test link must be https://play.google.com/apps/testing/...'),
      apps_gizlilik_link_check: T('Gizlilik politikası bağlantısı https:// ile başlamalı.', 'The privacy policy link must start with https://'),
      apps_simge_check: T('Geçerli bir uygulama logosu (simge) seç.', 'Choose a valid app icon (logo).') };
    for (var k in K) if (m.indexOf(k) >= 0) return K[k];
    if (/violates|constraint|duplicate key|null value/i.test(m)) return T('Bilgilerden biri eksik ya da hatalı. Kontrol edip tekrar dene.', 'Something is missing or invalid. Check and try again.');
    if (/Failed to fetch|NetworkError|network/i.test(m)) return T('İnternet bağlantısı yok gibi. Tekrar dene.', 'Looks like you are offline. Try again.');
    return m;
  }

  window.Erkam = {
    sb: sb,
    get state() { return cur; },
    onChange: function (f) { subs.push(f); if (cur.ready) f(cur); },
    refresh: async function () { await loadProfile(); emit(); },
    vitrinUrl: function (p) {
      if (!p) return '';
      if (/^https:\/\//.test(p)) return p;
      return URL + '/storage/v1/object/public/vitrin/' + String(p).split('/').map(encodeURIComponent).join('/');
    },
    simgeUrl: function (p) {
      if (!p) return '';
      if (/^https:\/\//.test(p)) return p;
      return URL + '/storage/v1/object/public/vitrin/' + String(p).split('/').map(encodeURIComponent).join('/');
    },
    google: async function () {
      var r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back() } });
      if (r.error) throw new Error(msg(r.error));
    },
    magic: async function (email, captcha) {
      email = String(email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Geçerli bir e-posta adresi yaz.');
      var r = await sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: back(), shouldCreateUser: true, captchaToken: captcha || undefined } });
      if (r.error) throw new Error(msg(r.error));
    },
    signOut: async function () { await sb.auth.signOut(); },
    rpc: async function (fn, args) {
      var r = await sb.rpc(fn, args || {});
      if (r.error) throw new Error(msg(r.error));
      return r.data;
    },
    msg: msg
  };
})();
