/* Erkam Console — geliştirici konsolu (gelistirici.html). Veri: gelistirici_paneli() RPC, karar: kanit_karar. */
var KONSOL_EN = {
  'geliştirici konsolu': 'developer console', 'İmece puanın': 'Your İmece points', 'Daralt': 'Collapse',
  'Genel bakış': 'Overview', 'Kanıtlar': 'Proofs', 'Testçiler': 'Testers', 'Analitik': 'Analytics', 'Geri bildirim': 'Feedback', 'Ayarlar': 'Settings', 'Genel': 'Overview',
  'Veriler yükleniyor…': 'Loading data…', 'Veriler yüklenemedi': 'Couldn’t load data',
  'İnternet bağlantın kopmuş olabilir. Kanıtların ve puanın güvende; sayfayı yenileyince kaldığın yerden devam eder.': 'Your connection may have dropped. Your proofs and points are safe; reload to continue where you left off.',
  'Tekrar dene': 'Try again', 'Hesabım': 'My account', 'başlarken': 'getting started', 'Henüz uygulaman yok': 'No apps yet',
  'Uygulamanı ekle; 15 gerçek testçi dolunca 14 günlük kapalı test herkes için aynı gün başlar. Bu konsol o andan itibaren her şeyi gösterir.': 'Add your app; once 15 real testers join, the 14-day closed test starts the same day for everyone. From then on this console shows everything.',
  'Uygulama ekle': 'Add app', '+ Uygulama ekle': '+ Add app', 'Nasıl çalışır?': 'How it works',
  'Google’a başvuruya hazır mısın?': 'Ready to apply to Google?', 'hazır': 'ready',
  'Üçü tamamlanınca Play Console’da “Üretime başvur” düğmesi açılır.': 'When all three are done, the “Apply for production” button opens in Play Console.',
  'Bekleyen kanıtlar': 'Pending proofs', 'Bekleyen kanıt yok. Temiz kanıtları yapay zekâ kendisi onaylıyor.': 'No pending proofs. AI approves clean proofs on its own.',
  'Günlük kanıt': 'Daily proofs', 'Onaylı': 'Approved', 'Bekleyen': 'Pending', 'Eksik': 'Missing', 'Geri bildirimler': 'Feedback',
  'Seçilenleri onayla': 'Approve selected', 'Reddet': 'Reject', 'Onayla': 'Approve',
  '24 saat içinde bakmazsan kanıt kendiliğinden onaylanır. Reddettiğin kanıta testçi 72 saat içinde itiraz edebilir.': 'If you don’t review within 24 hours, the proof is approved automatically. Testers can appeal a rejection within 72 hours.',
  'Testçi': 'Tester', 'Durum': 'Status', 'Onaylı gün': 'Approved days', 'Kaçırılan': 'Missed', 'Son kanıt': 'Last proof', 'Son 9 gün': 'Days so far',
  '3 gün üst üste kanıt yüklemeyen testçi çıkar, sıradaki yedek o gün aktif olur. Testçi sayın 12’nin altına düşmez.': 'A tester who misses 3 days in a row drops out and the next spare joins that day, so you never fall below 12.',
  'Testçi tutma': 'Tester retention', 'Gemini kararları': 'Gemini decisions', 'Testçi × gün': 'Tester × day',
  'Test sürerken logo ve örnek ekranlar kilitli. Gemini kanıtları bunlarla karşılaştırıyor; test bitince değiştirebilirsin.': 'The icon and screenshots are locked while the test runs, because Gemini compares proofs with them. You can change them after the test.',
  'Uygulama bilgisi': 'App info', 'Logo ve örnek ekranlar': 'Icon and screenshots', 'Kilitli': 'Locked', 'Telegram bildirimleri': 'Telegram notifications',
  'Bağlı': 'Connected', 'Bağlı değil. Kanıt geldiğinde haber almak için bağla.': 'Not connected. Connect to hear about new proofs.', 'Bildirim ayarları →': 'Notification settings →', 'Dil': 'Language',
  'Testçi ara…': 'Search testers…', 'Testçi ara': 'Search testers', 'Temayı değiştir': 'Toggle theme', 'Kenar çubuğunu daralt ya da genişlet': 'Collapse or expand sidebar',
  'Kanıtı büyüt': 'Open proof', 'Örnek ekranı büyüt': 'Open screenshot', 'Seç': 'Select', 'Konsol bölümleri': 'Console sections'
};

class Page extends DCLogic {
  constructor() {
    super();
    var tema = 'koyu', lang = 'tr';
    try { tema = localStorage.getItem('erkam-konsol-tema') || (matchMedia('(prefers-color-scheme: light)').matches ? 'acik' : 'koyu'); } catch (e) {}
    try { var l = localStorage.getItem('erkam-lang'); lang = l === 'en' || l === 'tr' ? l : (/^tr\b/i.test(navigator.language || '') ? 'tr' : 'en'); } catch (e) {}
    var b = 0; var h = (location.hash || '').slice(1); var YOL = ['genel', 'kanitlar', 'testciler', 'analitik', 'geri-bildirim', 'ayarlar']; if (YOL.indexOf(h) >= 0) b = YOL.indexOf(h);
    this.state = { acik: true, b: b, f: 0, hover: -1, tema: tema, lang: lang, s: 0, sec: {}, ara: '', yuklendi: false, veri: [], url: {}, pr: {} };
  }
  componentDidMount() {
    document.documentElement.lang = this.state.lang;
    this.componentDidUpdate();
    Erkam.onChange((a) => {
      if (!a.user) { location.replace('giris.html?sonra=' + encodeURIComponent(location.pathname.slice(1) + location.hash)); return; }
      this.setState({ pr: a.profile || {}, email: a.user.email || '' });
      if (!this._yuklendi) { this._yuklendi = true; this.yukle(); }
    });
    document.addEventListener('click', (e) => { if (this.state.seciciAcik && !e.target.closest('.secici')) this.setState({ seciciAcik: false }); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.state.seciciAcik) this.setState({ seciciAcik: false }); });
  }
  componentDidUpdate() { this.cevir(); var bg = this.state.tema === 'acik' ? '#F3F6F9' : '#070D18'; document.documentElement.style.background = bg; document.body.style.background = bg; var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', bg); }
  setState(p) {
    if (p && (p.lang === 'tr' || p.lang === 'en')) { try { localStorage.setItem('erkam-lang', p.lang); } catch (e) {} document.documentElement.lang = p.lang; }
    if (p && p.tema) { try { localStorage.setItem('erkam-konsol-tema', p.tema); } catch (e) {} }
    return super.setState(p);
  }
  cevir() {
    if (this.state.lang !== 'en') return;
    var root = document.getElementById('app'); if (!root) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { var t = n.nodeValue.trim(); if (t && KONSOL_EN[t]) n.nodeValue = n.nodeValue.replace(t, KONSOL_EN[t]); }
    root.querySelectorAll('[aria-label],[placeholder],[alt]').forEach(function (el) {
      ['aria-label', 'placeholder', 'alt'].forEach(function (a) { var v = el.getAttribute(a); if (v && KONSOL_EN[v]) el.setAttribute(a, KONSOL_EN[v]); });
    });
  }
  async yukle() {
    this.setState({ hataVar: false });
    try {
      var d = await Erkam.rpc('gelistirici_paneli');
      var yol = []; d.forEach((t) => t.kanitlar.forEach((k) => { if (k.dosya) yol.push(k.dosya); }));
      var url = {};
      for (var i = 0; i < yol.length; i += 100) {
        var r = await Erkam.sb.storage.from('kanitlar').createSignedUrls(yol.slice(i, i + 100), 3600);
        (r.data || []).forEach((u) => { if (u.signedUrl) url[u.path] = u.signedUrl; });
      }
      this.setState({ veri: d, url: url, yuklendi: true, sec: {} });
    } catch (e) { this.setState({ hataVar: true, hataKod: Erkam.msg(e), yuklendi: true }); }
  }
  async karar(ids, onay) {
    try {
      for (var i = 0; i < ids.length; i++) await Erkam.rpc('kanit_karar', { p_proof: ids[i], p_onay: onay });
    } catch (e) { alert(Erkam.msg(e)); }
    this.yukle();
  }
  renderVals() {
    var S = this.state, EN = S.lang === 'en', T = (a, b) => (EN ? b : a), pr = S.pr || {};
    var D = S.veri || [];
    var GY = (g) => T(g + '. gün', 'Day ' + g);
    var v = {};
    var ON = 'background:var(--vuz);color:var(--vu)', OFF = 'background:transparent;color:var(--m2)';
    var IK = ['M3 13h8V3H3zM13 21h8V11h-8zM13 3v6h8V3zM3 21h8v-6H3z', 'M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11', 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8', 'M3 3v18h18M7 15l4-4 3 3 6-6', 'M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z', 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z'];
    var AYAR_IK = 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6';
    var BL = [T('Genel bakış', 'Overview'), T('Kanıtlar', 'Proofs'), T('Testçiler', 'Testers'), T('Analitik', 'Analytics'), T('Geri bildirim', 'Feedback'), T('Ayarlar', 'Settings')];
    var YOL = ['genel', 'kanitlar', 'testciler', 'analitik', 'geri-bildirim', 'ayarlar'];
    var git = (i) => () => { this.setState({ b: i, seciciAcik: false }); try { history.replaceState(null, '', '#' + YOL[i]); } catch (e) {} window.scrollTo({ top: 0 }); };
    // genel kabuk
    v.tema = S.tema === 'acik' ? 'acik' : '';
    v.marka = 'Erkam Console';
    v.temaDegis = () => this.setState({ tema: S.tema === 'acik' ? 'koyu' : 'acik' });
    v.temaIkon = S.tema === 'acik' ? 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z' : 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6L4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 17a5 5 0 100-10 5 5 0 000 10z';
    v.acik = S.acik; v.yanW = S.acik ? '240px' : '68px'; v.yanOk = S.acik ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'; v.yanDegis = () => this.setState({ acik: !S.acik });
    v.trOn = EN ? 'false' : 'true'; v.enOn = EN ? 'true' : 'false';
    v.setTr = () => this.setState({ lang: 'tr' }); v.setEn = () => this.setState({ lang: 'en' });
    v.trSt = EN ? 'background:transparent;color:var(--m2)' : 'background:var(--y1);color:var(--m1)';
    v.enSt = EN ? 'background:var(--y1);color:var(--m1)' : 'background:transparent;color:var(--m2)';
    v.ilk = ((pr.ad || S.email || '?')[0] || '?').toLocaleUpperCase('tr');
    var puan = pr.puan || 0;
    v.puan = (puan > 0 ? '+' : puan < 0 ? '−' : '') + Math.abs(puan); v.puanRenk = puan < 0 ? 'var(--uyr)' : 'var(--vu)';
    v.puanAlt = puan < 0 ? T('Borç her onaylı günle kapanır', 'Your debt shrinks with each approved day') : T('Başkalarını test ettikçe artar', 'Grows as you test others');
    v.ara = (e) => this.setState({ ara: e.target.value || '' }); v.araDeger = S.ara;
    v.tekrar = () => this.yukle();
    v.bes = [1, 2, 3, 4, 5];
    v.yukleniyor = !S.yuklendi; v.hata = S.yuklendi && !!S.hataVar; v.hataKod = S.hataKod || '';
    v.bos = S.yuklendi && !S.hataVar && !D.length; v.normal = S.yuklendi && !S.hataVar && !!D.length;
    v.adimlar = [T('Logo, ad ve 2–4 örnek ekran', 'Icon, name and 2–4 screenshots'), T('Play test bağlantısı ve paket adı', 'Play test link and package name'), T('Sahipliğini doğrula', 'Verify ownership'), T('15 testçi dolunca test başlar', 'Test starts at 15 testers')].map((l, i) => ({ n: String(i + 1), l: l }));
    var sec = Math.min(S.s || 0, Math.max(0, D.length - 1)), TS = D[sec];
    // uygulama seçici
    var DUR = (t) => ({ kayit: T('kayıt', 'sign-up'), suruyor: (t.gun || 0) + '/14', durdu: T('durdu', 'paused'), bitti: T('bitti', 'done'), kapandi: T('kapandı', 'closed') })[t.durum] || t.durum;
    v.seciciAcik = !!S.seciciAcik; v.seciciAc = () => this.setState({ seciciAcik: !S.seciciAcik });
    v.uygulamalar = D.map((t, i) => { var ic = Erkam.simgeUrl(t.simge); return { ad: t.ad, ic: ic, img: !!ic, noImg: !ic, h: (t.ad || '?')[0], durum: DUR(t), on: i === sec ? 'true' : 'false', st: i === sec ? 'background:var(--y2)' : 'background:transparent', sec: () => this.setState({ s: i, seciciAcik: false, sec: {}, f: 0 }) }; });
    v.appAd = TS ? TS.ad : T('Uygulama yok', 'No app'); v.appIc = TS ? Erkam.simgeUrl(TS.simge) : ''; v.appImg = !!v.appIc; v.appNoImg = !v.appIc;
    v.appL = TS ? ((TS.ad || '?')[0] || '?').toLocaleUpperCase('tr') : '+'; v.appGun = TS ? DUR(TS) : '';
    v.slug = TS ? (TS.paket || '').split('.').pop() : 'erkam';
    var sayfa = S.b; v.baslik = BL[sayfa]; v.yolAd = YOL[sayfa];
    for (var bi = 0; bi < 6; bi++) v['b' + bi] = sayfa === bi;
    v.geriyeGit = git(4);
    var bos = { ozet: [], kuyrukKisa: [], cubuk: [], izgara: [], filtre: [], kuyruk: [], testciler: [], tutIzgara: [], tutNokta: [], gemini: [], lejant: [], gunBaslik: [], isi: [], geri: [], alanlar: [], ornekler: [], sartlar: [] };
    Object.assign(v, bos);
    var bekleyenSay = TS ? TS.kanitlar.filter((k) => k.durum === 'bekliyor').length : 0;
    v.menu = BL.map((l, i) => ({ l: l, p: IK[i], rozet: i === 1 && bekleyenSay ? String(bekleyenSay) : '', git: git(i), st: i === sayfa ? ON : OFF }));
    var SEK = [[0, BL[0] === 'Overview' ? 'Overview' : 'Genel', IK[0]], [1, BL[1], IK[1]], [2, BL[2], IK[2]], [3, BL[3], IK[3]], [5, BL[5], AYAR_IK]];
    v.sekme = SEK.map((s) => ({ l: s[1], p: s[2], rozet: s[0] === 1 && bekleyenSay ? String(bekleyenSay) : '', git: git(s[0]), st: s[0] === sayfa || (s[0] === 0 && sayfa === 4) ? 'color:var(--vu)' : 'color:var(--m2)', hap: s[0] === sayfa || (s[0] === 0 && sayfa === 4) ? 'background:var(--vuz)' : '' }));
    v.zil = bekleyenSay > 0; v.zilAria = bekleyenSay ? T('Bildirimler, ' + bekleyenSay + ' kanıt bekliyor', 'Notifications, ' + bekleyenSay + ' proofs pending') : T('Bildirimler', 'Notifications');
    v.kanitaGit = git(1);
    v.tgBagli = !!pr.telegram_id; v.tgYok = !pr.telegram_id; v.tgAd = pr.telegram_ad ? '@' + String(pr.telegram_ad).replace(/^@/, '') : 'Telegram';
    v.durumYazi = ''; v.durumRenk = 'var(--m3)';
    if (!TS) { v.kilitli = false; return v; }

    // ---- veri
    var gun = TS.gun || 0, U = TS.uyeler || [], K = TS.kanitlar || [];
    var gecen = TS.durum === 'bitti' ? 14 : TS.durum === 'suruyor' || TS.durum === 'durdu' ? gun : 0;
    var asil = U.filter((u) => ['aktif', 'bitirdi', 'cikti'].indexOf(u.durum) >= 0);
    var aktif = U.filter((u) => u.durum === 'aktif' || u.durum === 'bitirdi');
    var yedek = U.filter((u) => u.durum === 'yedek').length;
    var onayliMi = (k) => k.durum === 'onay' || k.durum === 'oto_onay';
    var bekleyen = K.filter((k) => k.durum === 'bekliyor');
    var gb = U.filter((u) => u.geri_bildirim).length;
    var DY = { kayit: T('Kayıt açık · ' + U.length + '/15 testçi', 'Sign-ups open · ' + U.length + '/15 testers'), suruyor: T('Test sürüyor · ' + gun + '. gün', 'Test running · day ' + gun), durdu: T('Test durdu', 'Test paused'), bitti: T('Test tamamlandı', 'Test completed'), kapandi: T('Test kapandı', 'Test closed') };
    v.durumYazi = DY[TS.durum] || TS.durum; v.durumRenk = TS.durum === 'suruyor' || TS.durum === 'bitti' ? 'var(--iyi)' : TS.durum === 'kayit' ? 'var(--uyr)' : 'var(--kot)';
    v.kilitli = !!TS.kilitli;
    var bugun = K.filter((k) => k.gun === gun && k.durum !== 'red').length;
    v.ozet = TS.durum === 'kayit' ? [
      { l: T('Kayıtlı testçi', 'Signed-up testers'), v: String(U.length), d: '/ 15', c: U.length >= 15 ? 'var(--iyi)' : 'var(--uyr)', alt: T('Dolunca test herkes için aynı gün başlar', 'Starts for everyone when full') },
      { l: T('Sahiplik', 'Ownership'), v: TS.sahiplik ? '✓' : '…', d: '', c: TS.sahiplik ? 'var(--iyi)' : 'var(--uyr)', alt: TS.sahiplik ? T('Vitrinde', 'Live in showcase') : T('Doğrulama bekliyor', 'Awaiting verification') },
      { l: T('İmece puanı', 'İmece points'), v: v.puan, d: puan < 0 ? T('borç', 'debt') : '', c: v.puanRenk, alt: v.puanAlt }]
      : [
      { l: T('Aktif testçi', 'Active testers'), v: String(aktif.length), d: T('/ 12 gerekli', '/ 12 needed'), c: aktif.length >= 12 ? 'var(--iyi)' : 'var(--kot)', alt: yedek + T(' yedek hazırda', ' spares ready') },
      { l: T('Bugünkü kanıt', 'Today’s proofs'), v: String(bugun), d: '/ ' + aktif.length, c: bugun >= aktif.length ? 'var(--iyi)' : 'var(--uyr)', alt: T(gun + '. gün', 'Day ' + gun) },
      { l: T('Onay bekleyen', 'Awaiting review'), v: String(bekleyen.length), d: T('24 sa', '24 h'), c: bekleyen.length ? 'var(--kot)' : 'var(--iyi)', alt: T('Bakmazsan kendiliğinden geçer', 'Auto-approved if not reviewed') },
      { l: T('Test günü', 'Test day'), v: String(gecen), d: '/ 14', c: 'var(--iyi)', alt: TS.baslangic ? T('Bitiş ', 'Ends ') + new Date(new Date(TS.baslangic).getTime() + 13 * 864e5).toLocaleDateString(EN ? 'en-GB' : 'tr-TR', { day: 'numeric', month: 'long' }) : '' },
      { l: T('İmece puanı', 'İmece points'), v: v.puan, d: puan < 0 ? T('borç', 'debt') : '', c: v.puanRenk, alt: puan < 0 ? T('Başkasını test et, kapanır', 'Test others to clear it') : T('Teşekkürler', 'Thanks') }];
    // hazırlık halkası
    var o1 = Math.min(aktif.length, 12) / 12, o2 = Math.min(TS.durum === 'bitti' ? 14 : Math.max(0, gun - (TS.durum === 'suruyor' ? 1 : 0)), 14) / 14, o3 = Math.min(gb, 12) / 12;
    var oran = (o1 + o2 + o3) / 3, yz = Math.round(oran * 100);
    v.yuzde = EN ? yz + '%' : '%' + yz; v.halkaAria = T('Google başvurusuna hazırlık yüzde ' + yz, 'Google application readiness ' + yz + ' percent');
    v.halka = (2 * Math.PI * 58 * oran).toFixed(1) + ' 400';
    v.sartlar = [{ l: T('12+ testçi', '12+ testers'), v: aktif.length + ' / 12', w: Math.round(o1 * 100) + '%' }, { l: T('14 gün kesintisiz', '14 days in a row'), v: gecen + ' / 14', w: Math.round(o2 * 100) + '%' }, { l: T('Geri bildirim', 'Feedback'), v: gb + ' / 12', w: Math.round(o3 * 100) + '%' }];
    // adlar ve avatar renkleri
    var AV = ['#A7F3D0', '#BAE6FD', '#FDE68A', '#FBCFE8', '#DDD6FE', '#FED7AA'];
    var uyeBil = {}; U.forEach((u, i) => { uyeBil[u.uye] = { ad: u.ad, h: (u.ad || '?').slice(0, 2).toLocaleUpperCase('tr'), av: 'background:' + AV[i % 6] + ';color:#0A1220' }; });
    var kim = (id) => uyeBil[id] || { ad: T('Testçi', 'Tester'), h: '?', av: 'background:var(--y3)' };
    var kalanSa = (k) => 24 - Math.floor((Date.now() - new Date(k.zaman)) / 36e5);
    v.kuyrukYok = !bekleyen.length;
    v.kuyrukKisa = bekleyen.slice(0, 3).map((k) => { var u = kim(k.uye), kl = kalanSa(k); return { ad: u.ad + ' · ' + GY(k.gun), h: u.h, not: k.neden || T('Yapay zekâ emin olamadı', 'AI wasn’t sure'), kalan: kl > 0 ? kl + T(' sa kaldı', 'h left') : T('birazdan geçer', 'soon') }; });
    v.tumuYazi = T('Tümü (' + bekleyen.length + ') →', 'All (' + bekleyen.length + ') →');
    // günlük kanıt grafiği
    var O = [], B = [], E = [];
    for (var d = 1; d <= 14; d++) {
      var kd = K.filter((k) => k.gun === d);
      O.push(kd.filter(onayliMi).length); B.push(kd.filter((k) => k.durum === 'bekliyor').length);
      var eks = d <= gecen && TS.durum !== 'kayit' ? Math.max(0, asil.length - kd.filter((k) => k.durum !== 'red').length) : 0;
      if (d === gun && TS.durum === 'suruyor') eks = 0; // bugün henüz bitmedi
      E.push(d <= gecen ? Math.min(eks, 15) : 0);
    }
    var ust = Math.max(15, ...O.map((x, i) => x + B[i] + E[i]));
    var X0 = 46, BW = 34, AD = 50.5, Y = (n) => 210 - n / ust * 190;
    v.izgara = [0, Math.round(ust / 3), Math.round(ust * 2 / 3), ust].map((n) => ({ y: Y(n), ty: Y(n) + 4, l: String(n) }));
    v.sinirY = Y(12); v.sinirTY = Y(12) - 6; v.sinirYazi = T('Google sınırı 12', 'Google minimum 12');
    v.sonGunBaslik = gecen ? T(gecen + ' gün', gecen + ' days') : T('Günler', 'Days');
    v.grafikCik = (e) => { var w = e.target.closest('[data-grafik]'); if (!e.relatedTarget || !w || !w.contains(e.relatedTarget)) { if (S.hover !== -1) this.setState({ hover: -1 }); } };
    v.cubuk = O.map((o, i) => {
      var b = B[i], e = E[i], x = X0 + i * AD, yo = Y(o), yb = Y(o + b), ye = Y(o + b + e), gecmis = i < Math.max(gecen, 1);
      return { x: x, w: BW, cx: x + BW / 2, g: String(i + 1), hx: x - 8, hw: BW + 16, yo: yo, ho: Math.max(0, 210 - yo), yb: yb, hb: Math.max(0, yo - yb - (b && o ? 2 : 0)), ye: ye, he: Math.max(0, yb - ye - (e && (o || b) ? 2 : 0)),
        op: S.hover === -1 || S.hover === i ? 1 : 0.45, lc: i + 1 === gun ? 'var(--vu)' : 'var(--m3)', fw: i + 1 === gun ? '600' : '400',
        ust: () => { if (gecmis && S.hover !== i) this.setState({ hover: i }); }, cik: () => {} };
    });
    var hv = S.hover;
    v.ipucu = hv >= 0 ? { gY: GY(hv + 1), t: TS.baslangic ? new Date(new Date(TS.baslangic).getTime() + hv * 864e5).toLocaleDateString(EN ? 'en-GB' : 'tr-TR', { day: 'numeric', month: 'short' }) : '', o: O[hv], b: B[hv], e: E[hv], sol: Math.min(88, Math.max(12, (X0 + hv * AD + BW / 2) / 760 * 100)).toFixed(1) + '%' } : null;
    v.grafikNot = TS.durum === 'kayit' ? T('Test başlayınca her günün kanıtları burada birikir.', 'Once the test starts, each day’s proofs show up here.') : T(asil.length + ' asıl testçi. Çubuğun üzerine gel ya da dokun: o günün sayıları.', asil.length + ' main testers. Hover or tap a bar for that day’s numbers.');
    // kanıtlar
    var fl = [[T('Bekleyen', 'Pending'), (k) => k.durum === 'bekliyor'], [T('Şüpheli', 'Suspicious'), (k) => !!k.supheli], [T('Onaylı', 'Approved'), onayliMi], [T('Reddedilen', 'Rejected'), (k) => k.durum === 'red']];
    var f = S.f || 0, aranan = (S.ara || '').toLocaleLowerCase('tr').trim();
    var adUyar = (id) => !aranan || (kim(id).ad || '').toLocaleLowerCase('tr').indexOf(aranan) >= 0;
    v.filtre = fl.map((x, i) => ({ l: x[0], n: String(K.filter(x[1]).length), git: () => this.setState({ f: i, sec: {} }), st: i === f ? 'background:var(--m1);color:var(--bg)' : 'background:transparent;color:var(--m1)' }));
    var liste = K.filter(fl[f][1]).filter((k) => adUyar(k.uye)).slice().reverse().slice(0, 60);
    var secS = S.sec || {}, secili = liste.filter((k) => k.durum === 'bekliyor' && secS[k.id]);
    var kutu = (on) => on ? 'background:#10B981' : 'box-shadow:inset 0 0 0 1.5px var(--m3)';
    v.topluVar = f === 0 && liste.length > 0;
    v.hepsiSecili = v.topluVar && secili.length === liste.length; v.hepsiKutu = kutu(v.hepsiSecili);
    v.hepsiniSec = () => { var y = {}; if (!v.hepsiSecili) liste.forEach((k) => { y[k.id] = true; }); this.setState({ sec: y }); };
    v.seciliYazi = secili.length ? T(secili.length + ' seçili', secili.length + ' selected') : T('Tümünü seç', 'Select all');
    v.topluKapali = !secili.length; v.topluSt = secili.length ? '' : 'opacity:.45;cursor:not-allowed';
    v.topluOnay = () => { if (secili.length) this.karar(secili.map((k) => k.id), true); };
    v.topluRed = () => { if (secili.length && confirm(T(secili.length + ' kanıt reddedilsin mi? Testçi 72 saat içinde itiraz edebilir.', 'Reject ' + secili.length + ' proofs? Testers can appeal within 72 hours.'))) this.karar(secili.map((k) => k.id), false); };
    v.listeBos = !liste.length; v.listeBosYazi = f === 0 ? T('Bekleyen kanıt yok. Temiz kanıtları yapay zekâ kendisi onaylıyor.', 'No pending proofs. AI approves clean proofs on its own.') : T('Bu filtrede kanıt yok.', 'No proofs in this filter.');
    var KR = (k) => {
      if (k.durum === 'oto_onay') return [T('Gemini: onayladı', 'Gemini: approved'), 'var(--iyi)', 'M8 12l3 3 5-6'];
      if (k.supheli) return [T('Gemini: şüpheli', 'Gemini: suspicious'), 'var(--kot)', 'M12 8v4M12 16h.01'];
      if (k.ai) return [T('Gemini: belirsiz', 'Gemini: unsure'), 'var(--uyr)', 'M12 8v4M12 16h.01'];
      if (k.durum === 'bekliyor') return [T('Gemini: bakıyor…', 'Gemini: checking…'), 'var(--m2)', 'M12 7v5l3 2'];
      return [T('Elle karar', 'Manual decision'), 'var(--m2)', 'M8 12l3 3 5-6'];
    };
    v.kuyruk = liste.map((k) => {
      var u = kim(k.uye), kl = kalanSa(k), kr = KR(k), bk = k.durum === 'bekliyor';
      return { ad: u.ad, gun: k.gun, gunY: GY(k.gun), saat: new Date(k.zaman).toLocaleString(EN ? 'en-GB' : 'tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
        kalan: bk ? (kl > 0 ? kl + T(' sa kaldı', 'h left') : T('birazdan geçer', 'soon')) : '', kalanRenk: kl <= 4 ? 'var(--kot)' : 'var(--uyr)',
        karar: kr[0], kararRenk: kr[1], kararIkon: kr[2], neden: k.neden || (bk ? T('Yapay zekâ henüz bir şey yazmadı.', 'No AI note yet.') : ''), cevap: k.cevap || '',
        img: (S.url || {})[k.dosya] || '', secilebilir: bk, sec: !!secS[k.id], kutu: kutu(!!secS[k.id]),
        secDegis: () => { var y = Object.assign({}, secS); if (y[k.id]) delete y[k.id]; else y[k.id] = true; this.setState({ sec: y }); },
        karar_ver: bk, sonuc: bk ? '' : (onayliMi(k) ? T('Onaylandı', 'Approved') : k.durum === 'red' ? T('Reddedildi', 'Rejected') : ''),
        onay: () => this.karar([k.id], true), red: () => { if (confirm(T('Bu kanıt reddedilsin mi? Testçi 72 saat içinde itiraz edebilir.', 'Reject this proof? The tester can appeal within 72 hours.'))) this.karar([k.id], false); } };
    });
    // testçiler
    var RK = { o: 'var(--iyi)', b: 'var(--uyr)', e: 'var(--kot)', g: 'var(--bos)' }, RL = EN ? { o: 'approved', b: 'pending', e: 'missing', g: 'not yet' } : { o: 'onaylı', b: 'bekliyor', e: 'eksik', g: 'henüz gelmedi' };
    var izOf = (u) => Array.from({ length: 14 }, (_, d) => {
      var kd = K.filter((k) => k.uye === u.uye && k.gun === d + 1);
      if (kd.some(onayliMi)) return 'o'; if (kd.some((k) => k.durum === 'bekliyor')) return 'b';
      if (d + 1 <= gecen && !(d + 1 === gun && TS.durum === 'suruyor') && u.durum !== 'yedek') return 'e';
      return 'g';
    });
    var DURUM = { aktif: [T('Aktif', 'Active'), 'var(--iyi)'], bitirdi: [T('Bitirdi', 'Finished'), 'var(--iyi)'], yedek: [T('Yedek', 'Spare'), 'var(--m3)'], kayitli: [T('Kayıtlı', 'Signed up'), 'var(--m3)'], cikti: [T('Çıktı', 'Dropped'), 'var(--kot)'], ayrildi: [T('Ayrıldı', 'Left'), 'var(--kot)'] };
    var gosterU = U.filter((u) => adUyar(u.uye));
    var C = 2 * Math.PI * 15, n = Math.max(1, gecen);
    v.testciler = gosterU.map((u) => {
      var iz = izOf(u).slice(0, n), say = { o: 0, b: 0, e: 0 }; iz.forEach((x) => { if (say[x] !== undefined) say[x]++; });
      var bas = 0, hd = ['o', 'b', 'e'].filter((x) => say[x]).map((x) => { var L = say[x] / n * C, s = { c: RK[x], d: Math.max(0.5, L - 1.5).toFixed(2) + ' ' + C.toFixed(2), o: (-bas).toFixed(2), t: say[x] + ' ' + RL[x] }; bas += L; return s; });
      var ds = DURUM[u.durum] || [u.durum, 'var(--m3)']; if (u.durum === 'aktif' && (u.kacirilan || 0) >= 2) ds = [T('Risk: ' + u.kacirilan + ' gün', 'Risk: ' + u.kacirilan + ' days'), 'var(--kot)'];
      var son = K.filter((k) => k.uye === u.uye).map((k) => k.zaman).sort().pop();
      var hAlt = [say.b ? say.b + ' ' + RL.b : '', say.e ? say.e + ' ' + RL.e : ''].filter(Boolean).join(' · ') || (gecen ? T('eksiksiz', 'no gaps') : T('başlamadı', 'not started'));
      var bil = kim(u.uye);
      return { ad: u.ad, h: bil.h, av: bil.av, d: ds[0], c: ds[1], o: String(say.o), k: String(say.e), kc: say.e ? 'var(--kot)' : 'var(--m2)', son: son ? new Date(son).toLocaleString(EN ? 'en-GB' : 'tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—',
        hd: hd, hY: gecen ? T('%' + Math.round(say.o / n * 100), Math.round(say.o / n * 100) + '%') : '—', hAlt: hAlt, hEt: say.o + ' / ' + n + ' ' + RL.o + ', ' + hAlt, izler: [] };
    });
    var cikan = U.filter((u) => u.durum === 'cikti').length;
    v.yedekBaslik = T('Yedekler: ' + yedek + ' hazır' + (cikan ? ', ' + cikan + ' devreye girdi' : ''), 'Spares: ' + yedek + ' ready' + (cikan ? ', ' + cikan + ' stepped in' : ''));
    // analitik: tutma
    var TX = (i) => 46 + i * (366 / 13), TY = (x) => 170 - x / 15 * 150, tut = [];
    var sonAktif = (u) => { var iz = izOf(u), son = 0; iz.forEach((x, i) => { if (x === 'o' || x === 'b') son = i + 1; }); return son + 2; };
    for (var td = 1; td <= Math.max(1, gecen); td++) tut.push(asil.filter((u) => u.durum !== 'cikti' || sonAktif(u) >= td).length);
    v.tutIzgara = [0, 5, 10, 15].map((x) => ({ y: TY(x), ty: TY(x) + 4, l: String(x) }));
    v.tutCizgi = gecen ? tut.map((x, i) => (i ? 'L' : 'M') + TX(i).toFixed(1) + ' ' + TY(x).toFixed(1)).join(' ') : '';
    v.tutAlan = gecen ? v.tutCizgi + ' L' + TX(tut.length - 1).toFixed(1) + ' 170 L' + TX(0) + ' 170 Z' : '';
    v.tutNokta = gecen ? tut.map((x, i) => ({ x: TX(i).toFixed(1), y: TY(x).toFixed(1), g: String(i + 1), t: (i + 1) + T('. gün: ' + x + ' aktif', ': ' + x + ' active') })) : [];
    v.tutOzet = gecen ? T(gecen + '. gün: ' + tut[tut.length - 1] + '/' + (asil.length || 0) + ' hâlâ aktif', 'Day ' + gecen + ': ' + tut[tut.length - 1] + '/' + asil.length + ' still active') : T('Test başlamadı', 'Not started');
    var gOn = K.filter((k) => k.durum === 'oto_onay').length, gSu = K.filter((k) => k.supheli).length, gBe = K.filter((k) => k.ai && !k.supheli && k.durum !== 'oto_onay').length, gTop = gOn + gSu + gBe;
    v.geminiToplam = gTop + T(' kanıt', ' proofs');
    v.gemini = [[T('Onay', 'Approved'), gOn, 'var(--iyi)'], [T('Belirsiz', 'Unsure'), gBe, 'var(--uyr)'], [T('Şüpheli', 'Suspicious'), gSu, 'var(--kot)']].map((g) => ({ l: g[0], n: String(g[1]), c: g[2], w: gTop ? (g[1] / gTop * 100).toFixed(1) + '%' : '0%', y: gTop ? T('%' + Math.round(g[1] / gTop * 100), Math.round(g[1] / gTop * 100) + '%') : '—' }));
    v.gbSay = String(gb);
    v.lejant = ['o', 'b', 'e', 'g'].map((x) => ({ c: RK[x], l: RL[x][0].toLocaleUpperCase('tr') + RL[x].slice(1) }));
    v.gunBaslik = Array.from({ length: 14 }, (_, x) => ({ l: String(x + 1), c: x + 1 === gun ? 'var(--vu)' : 'var(--m3)', w: x + 1 === gun ? '600' : '400' }));
    v.isi = gosterU.filter((u) => u.durum !== 'kayitli').map((u) => ({ ad: u.ad, h: izOf(u).map((x, i) => ({ c: RK[x], t: u.ad + ' · ' + (i + 1) + T('. gün · ', ' · ') + RL[x] })) }));
    // geri bildirim = günlük soru cevapları
    var cev = K.filter((k) => k.cevap && String(k.cevap).trim()).filter((k) => adUyar(k.uye)).slice().reverse();
    v.geri = cev.slice(0, 80).map((k) => { var u = kim(k.uye); return { ad: u.ad, h: u.h, av: u.av, gun: k.gun, gunY: GY(k.gun), etiket: T('günlük soru', 'daily question'), m: k.cevap }; });
    v.geriSay = String(cev.length);
    v.geriBos = !cev.length; v.geriBosYazi = TS.soru ? T('Testçilerin “' + TS.soru + '” sorusuna verdiği cevaplar burada görünecek.', 'Testers’ answers to “' + TS.soru + '” will show here.') : T('Testçiler kanıtla birlikte not yazınca burada görünür. Uygulamana günlük soru eklemek için bize yaz.', 'Testers’ notes with their proofs will show here.');
    // ayarlar
    v.alanlar = [
      { l: T('Uygulama adı', 'App name'), v: TS.ad, duz: true, link: '', cls: '' },
      { l: T('Paket adı', 'Package name'), v: TS.paket, duz: true, link: '', cls: 'mono' },
      { l: T('Play test bağlantısı', 'Play test link'), v: TS.opt_in || '—', duz: !TS.opt_in, link: TS.opt_in || '', cls: 'mono' },
      { l: T('Gizlilik politikası', 'Privacy policy'), v: TS.gizlilik || '—', duz: !TS.gizlilik, link: TS.gizlilik || '', cls: 'mono' },
      { l: T('Günlük soru (testçilere)', 'Daily question (to testers)'), v: TS.soru || '—', duz: true, link: '', cls: '' }];
    v.ornekler = (TS.ornekler || []).map((p) => ({ u: Erkam.vitrinUrl(p) }));
    v.logoNot = TS.kilitli ? T('Değiştirmek için testin bitmesini bekle.', 'Wait for the test to finish to change these.') : T('Logo ve ekranlar uygulama eklerken yüklenir.', 'The icon and screenshots are uploaded when you add the app.');
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
