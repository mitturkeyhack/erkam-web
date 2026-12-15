class Page extends Component {
  componentDidMount() {
    if (super.componentDidMount) super.componentDidMount();
    let l = null; try { l = localStorage.getItem('erkam-lang'); } catch (e) {}
    if (l !== 'tr' && l !== 'en') l = /^tr\b/i.test(navigator.language || '') ? 'tr' : 'en';
    this.setState({ lang: l });
    try { const q = new URLSearchParams(location.search).get('sonra'); if (q && /^[a-z]+\.html(#[a-z]+)?$/.test(q)) sessionStorage.setItem('erkam-sonra', q); } catch (e) {}
    if (/[?&]kayit=1/.test(location.search)) this.setState({ kayit: true });
    // Bot koruması (Cloudflare Turnstile): e-posta bağlantısı için
    const ts = document.createElement('script'); ts.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; ts.async = true;
    ts.onload = () => ['ts1', 'ts2'].forEach((id) => { const el = document.getElementById(id); if (el && window.turnstile) window.turnstile.render(el, { sitekey: '0x4AAAAAAGwkqILIKXhvULoL', language: (this.state.lang || 'tr'), size: 'flexible', callback: (t) => { this._ts = t; }, 'expired-callback': () => { this._ts = null; } }); });
    document.head.appendChild(ts);
    Erkam.onChange((a) => { if (a.user) { let h = 'hesap.html'; try { h = sessionStorage.getItem('erkam-sonra') || h; sessionStorage.removeItem('erkam-sonra'); } catch (e) {} location.replace(h); } });
  }
  bag(id) {
    const m = ((document.getElementById(id) || {}).value || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { this.setState({ mesaj: (this.state.lang === 'en' ? 'Enter a valid email address.' : 'Geçerli bir e-posta adresi yaz.'), hata: true }); return; }
    this.setState({ mesgul: true, mesaj: '' });
    Erkam.magic(m, this._ts).then(() => this.setState({ mesgul: false, hata: false, mesaj: (this.state.lang === 'en' ? 'Link sent. Tap the link in the email sent to ' + m + '.' : 'Bağlantı gönderildi. ' + m + ' adresine gelen e-postadaki bağlantıya dokun.') }))
      .catch((e) => { this.setState({ mesgul: false, hata: true, mesaj: /captcha/i.test(String(e && e.message || e)) ? (this.state.lang === 'en' ? 'Complete the robot check, then try again.' : 'Robot doğrulamasını tamamla, sonra tekrar dene.') : Erkam.msg(e) }); try { window.turnstile && window.turnstile.reset(); } catch (x) {} this._ts = null; });
  }
  renderVals() {
    const v = super.renderVals(), S = this.state;
    v.google = () => { this.setState({ mesgul: true, mesaj: '' }); Erkam.google().catch((e) => this.setState({ mesgul: false, hata: true, mesaj: Erkam.msg(e) })); };
    v.bag1 = () => this.bag('gm1'); v.bag2 = () => this.bag('gm2');
    v.mesgul = !!S.mesgul; v.mesaj = S.mesaj || '';
    const EN = S.lang === 'en', A = EN ? GT_EN : GT_TR;
    v.gt = { ph: EN ? 'your email address' : 'e-posta adresin', h1: EN ? 'Sign in' : 'Giriş yap', h2: EN ? 'Create account' : 'Hesap oluştur' };
    A.forEach((x, i) => { v.gt['g' + i] = x; });
    if (v.gt.g11 === 've') v.gt.g11 = ' ve '; if (v.gt.g11 === ' and ') v.gt.g11 = ' and ';
    if (EN && v.panolar) v.panolar = v.panolar.map((p, i) => Object.assign({}, p, i === 0
      ? { baslik: 'Join İmece', alt: 'Get your app ready for Google Play with 12 real testers in 14 days. Free.', dugme: 'Create account' }
      : { baslik: 'Welcome back', alt: 'Already have an account? Your tests and points are waiting.', dugme: 'Sign in' }));
    const on = 'background:#0A1220;color:#F2F4F1', off = 'background:rgba(255,255,255,.85);color:#0A1220';
    v.trSt = EN ? off : on; v.enSt = EN ? on : off;
    v.trSec = () => { try { localStorage.setItem('erkam-lang', 'tr'); } catch (e) {} this.setState({ lang: 'tr' }); };
    v.enSec = () => { try { localStorage.setItem('erkam-lang', 'en'); } catch (e) {} this.setState({ lang: 'en' }); };
    v.mesajSt = S.hata ? 'background:#FEF2F2;color:#991B1B' : 'background:#ECFDF5;color:#065F46';
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
