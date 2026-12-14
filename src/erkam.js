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
      setTimeout(async function () { await loadProfile(); cur.ready = true; emit(); if (u) cihaz(); }, 0);
    }
  });

  // Hile kontrolü için tarayıcıya rastgele bir kimlik (kişisel bilgi içermez). Sunucu yalnız özetini saklar; kimseyi engellemez.
  function cihaz() {
    var id = null;
    try { id = localStorage.getItem('erkam-cihaz'); if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, ''); localStorage.setItem('erkam-cihaz', id); } } catch (e) {}
    if (id) sb.rpc('cihaz_bildir', { p_cihaz: id }).then(function () {}, function () {});
  }

  function back() { return location.origin + location.pathname; }
  function msg(e) {
    var m = (e && (e.message || e.error_description)) || String(e);
    if (/rate limit|too many/i.test(m)) return 'Çok sık denedin. Biraz bekleyip tekrar dene.';
    return m;
  }

  window.Erkam = {
    sb: sb,
    get state() { return cur; },
    onChange: function (f) { subs.push(f); if (cur.ready) f(cur); },
    refresh: async function () { await loadProfile(); emit(); },
    google: async function () {
      var r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back() } });
      if (r.error) throw new Error(msg(r.error));
    },
    magic: async function (email) {
      email = String(email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Geçerli bir e-posta adresi yaz.');
      var r = await sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: back(), shouldCreateUser: true } });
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
