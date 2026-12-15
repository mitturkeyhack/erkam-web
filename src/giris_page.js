class Page extends Component {
  componentDidMount() {
    if (super.componentDidMount) super.componentDidMount();
    let l = null; try { l = localStorage.getItem('erkam-lang'); } catch (e) {}
    if (l !== 'tr' && l !== 'en') l = /^tr\b/i.test(navigator.language || '') ? 'tr' : 'en';
    this.setState({ lang: l });
    try { let q = new URLSearchParams(location.search).get('sonra'); if (q) { q = q.replace(/^\//, ''); if (/^[a-z0-9-]+(\.html)?(#[a-z0-9-]+)?$/i.test(q)) sessionStorage.setItem('erkam-sonra', q); } } catch (e) {}
    this._ts = { gm1: null, gm2: null }; this._wid = { gm1: null, gm2: null };
    this.dilUygula(l);
    window.addEventListener('pageshow', () => this.setState({ mesgul: false }));
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && (e.target.id === 'gm1' || e.target.id === 'gm2')) { e.preventDefault(); this.bag(e.target.id); } });
    if (/[?&]kayit=1/.test(location.search)) this.setState({ kayit: true });
    // Bot koruması (Cloudflare Turnstile): e-posta bağlantısı için
    const ts = document.createElement('script'); ts.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; ts.async = true;
    ts.onload = () => [['ts1', 'gm1'], ['ts2', 'gm2']].forEach(([id, k]) => { const el = document.getElementById(id); if (el && window.turnstile) this._wid[k] = window.turnstile.render(el, { sitekey: '0x4AAAAAAGwkqILIKXhvULoL', language: (this.state.lang || 'tr'), size: 'flexible', callback: (t) => { this._ts[k] = t; }, 'expired-callback': () => { this._ts[k] = null; }, 'error-callback': () => { this._ts[k] = null; } }); });
    document.head.appendChild(ts);
    Erkam.onChange((a) => { if (a.user) { let h = 'hesap.html'; try { h = sessionStorage.getItem('erkam-sonra') || h; sessionStorage.removeItem('erkam-sonra'); } catch (e) {} location.replace(h); } });
  }
  dilUygula(l) {
    document.documentElement.lang = l;
    document.title = l === 'en' ? 'Sign in — Erkam' : 'Giriş — Erkam';
  }
  bag(id) {
    if (this.state.mesgul) return;
    const EN = this.state.lang === 'en';
    const m = ((document.getElementById(id) || {}).value || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { this.setState({ mesaj: (this.state.lang === 'en' ? 'Enter a valid email address.' : 'Geçerli bir e-posta adresi yaz.'), hata: true }); return; }
    if (window.turnstile && !this._ts[id]) { this.setState({ mesaj: EN ? 'Wait for the robot check to finish, then try again.' : 'Robot doğrulamasının bitmesini bekle, sonra tekrar dene.', hata: true }); return; }
    this.setState({ mesgul: true, mesaj: '' });
    Erkam.magic(m, this._ts[id] || undefined).then(() => this.setState({ mesgul: false, hata: false, mesaj: (EN ? 'Link sent to ' + m + '. Open the link on this device and in this browser.' : 'Bağlantı ' + m + ' adresine gönderildi. Bağlantıyı bu cihazda ve bu tarayıcıda aç.') }))
      .catch((e) => { this.setState({ mesgul: false, hata: true, mesaj: /captcha/i.test(String(e && e.message || e)) ? (this.state.lang === 'en' ? 'Complete the robot check, then try again.' : 'Robot doğrulamasını tamamla, sonra tekrar dene.') : Erkam.msg(e) }); try { window.turnstile && this._wid[id] != null && window.turnstile.reset(this._wid[id]); } catch (x) {} this._ts[id] = null; });
  }
  renderVals() {
    const v = super.renderVals(), S = this.state;
    v.google = () => { this.setState({ mesgul: true, mesaj: '' }); Erkam.google().catch((e) => this.setState({ mesgul: false, hata: true, mesaj: Erkam.msg(e) })); };
    v.bag1 = () => this.bag('gm1'); v.bag2 = () => this.bag('gm2');
    if (v.degis) { const d = v.degis; v.degis = (e) => { this.setState({ mesaj: '', hata: false }); return d(e); }; }
    v.mesgul = !!S.mesgul; v.mesaj = S.mesaj || '';
    const EN = S.lang === 'en', A = EN ? GT_EN : GT_TR;
    v.gt = { ph: EN ? 'your email address' : 'e-posta adresin', h1: EN ? 'Sign in' : 'Giriş yap', h2: EN ? 'Create account' : 'Hesap oluştur' };
    A.forEach((x, i) => { v.gt['g' + i] = x; });
    v.gt.g11 = EN ? ' and ' : ' ve '; v.gt.g10 = EN ? '.' : ' kabul edersin.';
    if (S.mesgul) { v.gt.g2 = EN ? 'Sending…' : 'Gönderiliyor…'; v.gt.g3 = v.gt.g2; }
    if (EN && v.panolar) v.panolar = v.panolar.map((p, i) => Object.assign({}, p, i === 0
      ? { baslik: 'Join İmece', alt: 'Get your app ready for Google Play with 12 real testers in 14 days. Free.', dugme: 'Create account' }
      : { baslik: 'Welcome back', alt: 'Already have an account? Your tests and points are waiting.', dugme: 'Sign in' }));
    const on = 'background:#0A1220;color:#F2F4F1', off = 'background:rgba(255,255,255,.85);color:#0A1220';
    v.trSt = EN ? off : on; v.enSt = EN ? on : off;
    v.trSec = () => { try { localStorage.setItem('erkam-lang', 'tr'); } catch (e) {} this.dilUygula('tr'); this.setState({ lang: 'tr', mesaj: '' }); };
    v.enSec = () => { try { localStorage.setItem('erkam-lang', 'en'); } catch (e) {} this.dilUygula('en'); this.setState({ lang: 'en', mesaj: '' }); };
    const on2 = 'background:#0A1220;color:#F2F4F1', off2 = 'background:transparent;color:#0A1220';
    v.trSt = EN ? off2 : on2; v.enSt = EN ? on2 : off2;
    v.mesajSt = S.hata ? 'background:#FEF2F2;color:#991B1B' : 'background:#ECFDF5;color:#065F46';
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
