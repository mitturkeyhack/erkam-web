#!/usr/bin/env python3
"""Tasarım dosyalarından (.dc.html) yayına hazır site üretir.

Kullanım: python3 build.py <tasarım klasörü>
Çıktı: site/ klasörü (Vercel bu klasörü yayınlar).
"""
import json
import pathlib
import re
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'design'
OUT = ROOT / 'site'

# Tasarımdaki /_blob/ kimlikleri -> sitedeki dosyalar
BLOBS = {
    'b706b63c8629d38ffc5a1c1279bbc6dc': 'img/erkam-simge.png',
    '1f2907e57cecfee8a423f9f2b07cb153': 'img/erkam-isaret-beyaz.png',
    'add64220ba64eb4f3039c95acb07e7c5': 'img/erkam-isaret-yesil.png',
    'ccbd84ff018d01e7643ce1cf8e78fcda': 'img/erkam-isaret-lacivert.png',
    'ab08e3b1cf53ab5b654761fcf4539798': 'img/apps/nagme.png',
    'df5dcc7e179de98d8e96c4d655110960': 'img/apps/temasa.png',
    'a31331d3884248acca7d50cc01d96c0e': 'img/apps/cezeri.png',
    'e225219008ccd229cc18bdb47cd3d028': 'img/apps/peyk.png',
    '8aa2e2ad0eed49fb95138287c6001714': 'img/apps/ortak-hatim.png',
    '2dfe7e6a36e6f537377b8655f25c746d': 'img/apps/fer.png',
    'd71d52e81edc499a8fa0b1edecfc8ada': 'img/atolye-masa.jpg',
    '3b0cee0977b8e9457b9f1e04bdbb4310': 'img/atolye-esnaf.jpg',
    '4c8587856d1772811ea1a34576c0049b': 'img/atolye-cami.jpg',
    '43284324925924abbb7c1620b7d1d79d': 'img/atolye-okul.jpg',
}

ADMIN = 'yonetim.html'  # yönetim paneli: Hesabım'dan yalnız yöneticiye görünür; şifre + güvenli cihaz (015)
AUTH = '<script src="js/supabase.js"></script>\n<script src="js/erkam.js"></script>'

SITE = 'https://erkam-web.vercel.app'   # alan adı alınınca değiştir

LEGAL = ['kosul', 'kvkk', 'cerez', 'hizmet', 'imece', 'iade']

HEAD = '''<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="tr_TR">
<meta property="og:image" content="{site}/img/atolye-masa.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#07493A">
<link rel="icon" href="img/erkam-simge.png">
{helmet}
</head>
<body>
<div id="app"></div>
<noscript><p style="padding:24px;font-family:sans-serif">Bu site JavaScript ile çalışır. Lütfen tarayıcında JavaScript’i aç.</p></noscript>
<script type="text/x-template" id="tpl">{body}</script>
<script src="js/mini.js"></script>
<script>
{script}
{extra}
</script>
</body>
</html>
'''


def split(path):
    s = path.read_text(encoding='utf-8')
    helmet = re.search(r'<helmet>(.*?)</helmet>', s, re.S).group(1)
    body = re.search(r'</helmet>(.*)</x-dc>', s, re.S).group(1)
    script = re.search(r'<script type="text/x-dc" data-dc-script[^>]*>(.*?)</script>', s, re.S).group(1)
    return helmet, body, script


def fix_blobs(t):
    def r(m):
        k = m.group(1)
        if k not in BLOBS:
            raise SystemExit('Bilinmeyen görsel: ' + k)
        return BLOBS[k]
    return re.sub(r'/_blob/([0-9a-f]{32})', r, t)


def page(name, title, desc, helmet, body, script, extra, pre=''):
    body = fix_blobs(body)
    helmet = fix_blobs(helmet)
    script = fix_blobs(script)
    assert '</script' not in body
    url = SITE + ('/' if name == 'index.html' else '/' + name[:-5])
    html = HEAD.format(url=url, site=SITE, title=title, desc=desc, helmet=helmet.strip(), body=body, script=script.strip(), extra=extra.strip())
    if pre:
        html = html.replace('<script src="js/mini.js"></script>', pre + '\n<script src="js/mini.js"></script>')
    (OUT / name).write_text(html, encoding='utf-8')


def build_home():
    helmet, body, script = split(SRC / 'Main.dc.html')
    body = body.replace('href="Imece.dc.html"', 'href="imece.html"')
    # Alt bilgideki yasal bağlantılar sırayla belgelere gider
    n = [0]
    def legal(m):
        i = n[0]; n[0] += 1
        return 'href="yasal.html#%s"' % LEGAL[i] if i < len(LEGAL) else 'href="yasal.html"'
    foot = body.find('<footer')
    body = body[:foot] + re.sub(r'href="Yasal\.dc\.html"', legal, body[foot:])
    body = body.replace('href="Yasal.dc.html"', 'href="yasal.html#cerez"')
    body = body.replace('href="Hesap.dc.html"', 'href="hesap.html"')
    # Hesap menüsünde örnek kişi yerine gerçek kullanıcı
    body = body.replace('>M<', '>{{meIni}}<').replace('>Mert Yılmaz<', '>{{meAd}}<').replace('>mert.yilmaz@gmail.com<', '>{{meMail}}<')
    i = body.index('<sc-if value="{{lgSent}}"')
    body = body[:i] + '<sc-if value="{{lgErr}}" hint-placeholder-val="{{ false }}"><div role="alert" style="position:relative;margin-top:14px;padding:14px 16px;border-radius:12px;background:rgba(248,113,113,.12);color:#FECACA;font-size:15px;line-height:1.5">{{lgErr}}</div></sc-if>' + body[i:]
    # Giriş penceresindeki koşul bağlantıları
    body = body.replace('{{t.lgTerms1}} <a href="#"', '{{t.lgTerms1}} <a href="yasal.html#kosul"', 1)
    body = body.replace('{{t.lgTerms3}} <a href="#"', '{{t.lgTerms3}} <a href="yasal.html#kvkk"', 1)
    # Canvas'ta "absolute" olan katmanlar gerçek sayfada ekrana sabitlenir
    body = body.replace('class="lg-back" style="position:absolute;', 'class="lg-back" style="position:fixed;')
    script = script.replace('const IMECE_SAYAC = {', 'const IMECE_SAYAC = window.IMECE_DATA || {', 1)
    assert 'window.IMECE_DATA' in script
    # Kayan vitrin + 4 adım (design/AnaSayfaYeni.dc.html, onaylı 2026-12-15): İmece en üstte, atölye aşağıda
    yh, yb, _ys = split(SRC / 'AnaSayfaYeni.dc.html')
    a = yb.index('<!-- KAYAN VİTRİN -->'); b = yb.rindex('</section>') + len('</section>')
    vit = yb[a:b].replace('padding:0 4vw', 'padding:0').replace('padding:64px 56px', 'padding:clamp(28px,5vw,64px) clamp(20px,4.5vw,56px) 96px') \
        .replace('padding:72px 56px', 'padding:clamp(32px,5.5vw,72px) clamp(20px,4.5vw,56px) 96px').replace('left:56px;right:56px', 'left:clamp(20px,4.5vw,56px);right:clamp(20px,4.5vw,56px)')
    vit = vit.replace('<button type="button" class="btn" style="min-height:52px;padding:0 26px;border-radius:999px;border:0;background:#10B981;', '<a href="imece.html" class="btn" style="display:inline-flex;align-items:center;text-decoration:none;min-height:52px;padding:0 26px;border-radius:999px;border:0;background:#10B981;', 1)
    vit = vit.replace('>Uygulamanı ekle</button>', '>{{t.v_ekle}}</a>', 1)
    vit = vit.replace('<button type="button" class="btn cam" style="min-height:52px;', '<a href="imece.html" class="btn cam" style="display:inline-flex;align-items:center;text-decoration:none;min-height:52px;', 1).replace('>Testçi ol</button>', '>{{t.v_testci}}</a>', 1)
    vit = vit.replace('<button type="button" class="btn" style="align-self:flex-start;min-height:52px;', '<a href="#teklif" class="btn" style="align-self:flex-start;display:inline-flex;align-items:center;text-decoration:none;min-height:52px;', 1).replace('>Teklif iste</button>', '>{{t.v_teklif}}</a>', 1)
    vit = vit.replace('grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;max-width:900px', 'grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(8px,1.5vw,16px);max-width:900px') \
        .replace('border-radius:22px;padding:26px"><div style="font:700 72px/1', 'border-radius:22px;padding:clamp(14px,2.4vw,26px)"><div style="font:700 clamp(40px,7vw,72px)/1') \
        .replace('<div style="margin-top:8px;font-size:17px;', '<div style="margin-top:8px;font-size:clamp(13px,1.6vw,17px);')
    VT = [('Ücretsiz · Gerçek insanlar · Karşılıklı', 'Free · Real people · Mutual'), ('Uygulamanı Google Play’e', 'Get your app on Google Play'), ('imeceyle', 'together'), ('çıkar.', '.'), ('Google yeni hesaplardan 12 testçiyle 14 günlük kapalı test istiyor. İmece’de geliştiriciler birbirinin uygulamasını test eder; sanal cihaz yok, ücret yok.', 'Google asks new accounts for a 14-day closed test with 12 testers. On İmece, developers test each other’s apps: no virtual devices, no fees.'), ('Hesap Defteri · kapalı test', 'Hesap Defteri · closed test'), ('9. gün', 'Day 9'), ('onaylı', 'approved'), ('bekliyor', 'pending'), ('eksik', 'missing'), ('Google Play · yeni kişisel geliştirici hesapları', 'Google Play · new personal developer accounts'), ('Yayına almadan önce kapalı test şart.', 'A closed test is required before you publish.'), ('test kullanıcısı, en az', 'testers, at least'), ('gün boyunca kesintisiz', 'days without a break'), ('İmece’de yedek testçi, biri bırakırsa testin yanmaz', 'spare testers on İmece, so one dropping out won’t sink your test'), ('Neden sanal cihaz değil?', 'Why not virtual devices?'), ('Gerçek insan, gerçek geri bildirim.', 'Real people, real feedback.'), ('Google kapalı testte uygulamanın gerçekten kullanılmasını ister. İmece’de her testçi her gün kanıt yükler, yapay zekâ kontrol eder, 14. gün geri bildirim yazar.', 'Google wants your app to be genuinely used during the closed test. On İmece every tester uploads daily proof, AI checks it, and on day 14 they write feedback.'), ('Uygulama atölyesi', 'App workshop'), ('Uygulaman yok mu? Senin için yapalım.', 'No app yet? We’ll build it for you.'), ('Esnaf, dernek, okul ya da kendi fikrin için ısmarlama Android uygulaması. Reklamsız, verini satmadan.', 'Custom Android apps for shops, associations, schools or your own idea. No ads, and we never sell your data.'), ('Dört adımda', 'In four steps')]
    for i, (tr, en) in enumerate(VT):
        k = '>' + tr + '<'
        if k in vit: vit = vit.replace(k, '>{{t.vt%d}}<' % i)
        else:
            k2 = '>' + tr
            if k2 in vit: vit = vit.replace(k2, '>{{t.vt%d}}' % i, 1)
            else:
                k3 = ' ' + tr + '<'
                assert k3 in vit, tr
                vit = vit.replace(k3, ' {{t.vt%d}}<' % i, 1)
    css = yh[yh.index('.slide{'):yh.index('</style>')]
    helmet = helmet.replace('</style>', css + '</style>', 1)
    t0 = body.index('<div id="top"')
    body = body[:t0] + '<div style="padding-top:clamp(12px,2cqw,24px)">' + vit + '</div>' + body[t0:]
    extra = r'''
class Page extends Component {
  componentDidMount() {
    try { const l = localStorage.getItem('erkam-lang'); if (l === 'en' || l === 'tr') this.setState({ lang: l }); } catch (e) {}
    try { const c = localStorage.getItem('erkam-cerez'); if (c) this.setState({ ck: 'no', ckPref: JSON.parse(c) }); } catch (e) {}
    if (super.componentDidMount) super.componentDidMount();
    Erkam.onChange((a) => this.setState({ signedIn: !!a.user, me: a.profile, meMail: a.user ? a.user.email : '', lgBusy: false }));
    this.setState({ vi: 0 }); this.vitrinTik();
    if (/[?&]giris=1/.test(location.search)) { this.setState({ loginOpen: true }); try { history.replaceState(null, '', location.pathname); } catch (e) {} }
  }
  vitrinTik() { clearTimeout(this._vt); this._vt = setTimeout(() => { this.setState({ vi: ((this.state.vi || 0) + 1) % 4 }); this.vitrinTik(); }, 6000); }
  vitrinGit(k) { this.setState({ vi: (k + 4) % 4 }); this.vitrinTik(); }
  setState(p) {
    if (p && p.loginOpen === true) { location.href = 'giris.html?sonra=' + encodeURIComponent(location.pathname.slice(1) + location.hash); return; }
    if (p && p.lang) { try { localStorage.setItem('erkam-lang', p.lang); } catch (e) {} document.documentElement.lang = p.lang; }
    if (p && p.ck === 'no') { try { localStorage.setItem('erkam-cerez', JSON.stringify(p.ckPref || this.state.ckPref)); } catch (e) {} }
    return super.setState(p);
  }
  renderVals() {
    const v = super.renderVals();
    // Giriş: Google + e-posta sihirli bağlantı (Supabase)
    const fail = (e) => this.setState({ lgBusy: false, lgErr: Erkam.msg(e) });
    v.signIn = () => { this.setState({ lgBusy: true, lgErr: '' }); Erkam.google().catch(fail); };
    v.sendLink = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      const m = (document.getElementById('lgmail') || {}).value;
      this.setState({ lgBusy: true, lgErr: '' });
      Erkam.magic(m).then(() => this.setState({ lgSent: true, lgBusy: false })).catch(fail);
    };
    v.signOut = () => { this.setState({ menuOpen: false }); Erkam.signOut(); };
    v.lgErr = this.state.lgErr || '';
    // Kayan vitrin
    const vi = this.state.vi || 0;
    v.s0 = vi === 0; v.s1 = vi === 1; v.s2 = vi === 2; v.s3 = vi === 3;
    const RK = ['background:#10B981', 'background:#F0D080', 'background:#F87171'];
    v.isi = []; for (let r = 0; r < 5; r++) for (let d = 0; d < 14; d++) v.isi.push(d > 8 ? 'background:rgba(255,255,255,.07)' : d === 8 ? (r % 2 ? RK[1] : RK[0]) : RK[(r * 7 + d * 3) % 17 === 0 ? 2 : ((r + d) % 11 === 0 ? 1 : 0)]);
    v.noktalar = [0, 1, 2, 3].map((k) => ({ l: (k + 1) + '', on: k === vi ? 'true' : 'false', git: () => this.vitrinGit(k),
      st: k === vi ? 'width:56px' : 'width:20px', ic: k === vi ? 'animation:ilerle 6s linear both' : 'width:0' }));
    v.geri = () => this.vitrinGit(vi - 1); v.ileri = () => this.vitrinGit(vi + 1);
    v.nedenler = [{ i: '1', t: 'Her gün kanıt', d: 'Testçi uygulamayı açıp ekran görüntüsü yükler.' },
      { i: '2', t: 'Yapay zekâ kontrolü', d: 'Başka günden ya da başka uygulamadan kanıt geçmez.' },
      { i: '3', t: 'Geri bildirim', d: '14. gün testçiler ne gördüklerini yazar.' }];
    v.adimlar = [{ n: '01', t: 'Hesabını aç', d: 'Google ile bir dokunuşta. Ücret yok.' },
      { n: '02', t: 'Uygulamanı ekle', d: 'Play kapalı test bağlantısı ve 2 ekran görüntüsü.' },
      { n: '03', t: '15 testçi gelsin', d: '12 asıl, 3 yedek. Dolunca test aynı gün başlar.' },
      { n: '04', t: 'Gün gün izle', d: 'Kanıtlar, grafikler, 14. gün Google’a başvur.' }];
    const EN = this.state.lang === 'en', VT = [["Ücretsiz · Gerçek insanlar · Karşılıklı", "Free · Real people · Mutual"], ["Uygulamanı Google Play’e", "Get your app on Google Play"], ["imeceyle", "together"], ["çıkar.", ""], ["Google yeni hesaplardan 12 testçiyle 14 günlük kapalı test istiyor. İmece’de geliştiriciler birbirinin uygulamasını test eder; sanal cihaz yok, ücret yok.", "Google asks new accounts for a 14-day closed test with 12 testers. On İmece, developers test each other’s apps: no virtual devices, no fees."], ["Hesap Defteri · kapalı test", "Hesap Defteri · closed test"], ["9. gün", "Day 9"], ["onaylı", "approved"], ["bekliyor", "pending"], ["eksik", "missing"], ["Google Play · yeni kişisel geliştirici hesapları", "Google Play · new personal developer accounts"], ["Yayına almadan önce kapalı test şart.", "A closed test is required before you publish."], ["test kullanıcısı, en az", "testers, at least"], ["gün boyunca kesintisiz", "days without a break"], ["İmece’de yedek testçi, biri bırakırsa testin yanmaz", "spare testers on İmece, so one dropping out won’t sink your test"], ["Neden sanal cihaz değil?", "Why not virtual devices?"], ["Gerçek insan, gerçek geri bildirim.", "Real people, real feedback."], ["Google kapalı testte uygulamanın gerçekten kullanılmasını ister. İmece’de her testçi her gün kanıt yükler, yapay zekâ kontrol eder, 14. gün geri bildirim yazar.", "Google wants your app to be genuinely used during the closed test. On İmece every tester uploads daily proof, AI checks it, and on day 14 they write feedback."], ["Uygulama atölyesi", "App workshop"], ["Uygulaman yok mu? Senin için yapalım.", "No app yet? We’ll build it for you."], ["Esnaf, dernek, okul ya da kendi fikrin için ısmarlama Android uygulaması. Reklamsız, verini satmadan.", "Custom Android apps for shops, associations, schools or your own idea. No ads, and we never sell your data."], ["Dört adımda", "In four steps"]];
    const tx = { v_ekle: EN ? 'Add your app' : 'Uygulamanı ekle', v_testci: EN ? 'Become a tester' : 'Testçi ol', v_teklif: EN ? 'Get a quote' : 'Teklif iste' };
    VT.forEach((p, i) => { tx['vt' + i] = p[EN ? 1 : 0]; });
    v.t = Object.assign({}, v.t, tx);
    if (EN) {
      v.nedenler = [{ i: '1', t: 'Daily proof', d: 'Each tester opens the app and uploads a screenshot.' }, { i: '2', t: 'AI check', d: 'Proof from another day or another app won’t pass.' }, { i: '3', t: 'Feedback', d: 'On day 14 testers write what they saw.' }];
      v.adimlar = [{ n: '01', t: 'Open an account', d: 'One tap with Google. No fees.' }, { n: '02', t: 'Add your app', d: 'Play closed-test link and 2 screenshots.' },
        { n: '03', t: '15 testers join', d: '12 main, 3 spares. The test starts the same day for all.' }, { n: '04', t: 'Follow day by day', d: 'Proofs, charts, and apply to Google on day 14.' }];
    }
    const ad = (this.state.me && this.state.me.ad) || (this.state.meMail || '').split('@')[0];
    v.meAd = ad; v.meMail = this.state.meMail || ''; v.meIni = (ad[0] || '?').toLocaleUpperCase('tr');
    // Gerçek veri gelene kadar grafik "örnek görünüm" olarak işaretlenir
    if (!window.IMECE_DATA || window.IMECE_DATA.ornek) {
      const en = this.state.lang === 'en';
      v.t = Object.assign({}, v.t, en
        ? { isLive: 'Sample view', isP: 'Once İmece opens, these numbers will come from its records and refresh every 5 minutes. One person can test several apps; the number in the middle counts each person once.', isUpd: 'These are sample numbers. When İmece opens, real figures from its records will appear here.' }
        : { isLive: 'Örnek görünüm', isP: 'İmece açılınca bu sayılar kayıtlardan gelecek ve 5 dakikada bir yenilenecek. Bir kişi birden çok uygulamayı test edebilir; ortadaki sayı her kişiyi bir kez sayar.', isUpd: 'Bunlar örnek sayılar. İmece açılınca burada kayıtlardan gelen gerçek sayılar görünecek.' });
    }
    v.sendOffer = (e) => {
      if (e && e.preventDefault) e.preventDefault();
      const g = (id) => ((document.getElementById(id) || {}).value || '').trim();
      const en = this.state.lang === 'en';
      const L = en ? ['New request', 'Name', 'Email', 'App type', 'When', 'Details'] : ['Yeni uygulama talebi', 'Ad', 'E-posta', 'Uygulama', 'Ne zaman', 'Anlatılan'];
      const msg = L[1] + ': ' + g('ad') + '\n' + L[2] + ': ' + g('iletisim') + '\n' + L[3] + ': ' + g('tur') + '\n' + L[4] + ': ' + g('tarih') + '\n\n' + L[5] + ':\n' + g('anlat');
      window.location.href = 'mailto:erkamsocialmedya@gmail.com?subject=' + encodeURIComponent(L[0] + ' - ' + (g('ad') || 'Erkam')) + '&body=' + encodeURIComponent(msg);
      this.setState({ sent: true });
    };
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page, { ck: 'no' });
'''
    page('index.html', 'Erkam — Uygulama atölyesi',
         'Esnafa, derneğe, okula ve kendi fikriyle gelen herkese Android uygulaması yazan atölye. Reklamsız Erkam uygulamaları ve Erkam İmece test topluluğu.',
         helmet, body, script, extra, pre='<script src="data/imece.js"></script>\n' + AUTH)


def build_legal():
    helmet, body, script = split(SRC / 'Yasal.dc.html')
    body = body.replace('href="Main.dc.html#atolye"', 'href="index.html#atolye"').replace('href="Main.dc.html"', 'href="index.html"')
    body = body.replace('href="Imece.dc.html"', 'href="imece.html"')
    # 1. aşama: hesap sayfası yok
    body = re.sub(r'\s*<a href="Hesap\.dc\.html"[^>]*>\{\{tx\.k2\}\}</a>', '', body)
    # Yazdır ve PDF düğmeleri tarayıcının yazdırma penceresini açar
    body = body.replace('<button type="button" style="display:flex;align-items:center;gap:8px;height:40px;', '<button type="button" onClick="{{printDoc}}" style="display:flex;align-items:center;gap:8px;height:40px;')
    extra = r'''
class Page extends Component {
  componentDidMount() {
    try { const l = localStorage.getItem('erkam-lang'); if (l === 'en' || l === 'tr') this.setState({ lang: l }); } catch (e) {}
    const fromHash = () => { const h = (location.hash || '').slice(1); if (DOCS.some((d) => d.id === h)) this.setState({ doc: h }); };
    fromHash(); window.addEventListener('hashchange', fromHash);
  }
  setState(p) {
    if (p && p.lang) { try { localStorage.setItem('erkam-lang', p.lang); } catch (e) {} document.documentElement.lang = p.lang; }
    if (p && p.doc && p.doc !== this.state.doc) { try { history.replaceState(null, '', '#' + p.doc); } catch (e) {} window.scrollTo(0, 0); }
    return super.setState(p);
  }
  renderVals() {
    const v = super.renderVals();
    v.printDoc = () => window.print();
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
'''
    page('yasal.html', 'Yasal metinler — Erkam', 'Erkam kullanım koşulları, KVKK aydınlatma metni, çerez politikası, hizmet sözleşmesi, İmece kuralları ve iptal-iade koşulları.', helmet, body, script, extra)


def build_account():
    helmet, body, script = split(SRC / 'Hesap.dc.html')
    script = re.sub(r'const IM = \[[^\]]*\];', 'const IM = [];', script)
    script = script.replace("['teklif', 'Teklif taleplerim', '2']", "['teklif', 'Teklif taleplerim', '']")  # eski taslak görselleri (kullanılmıyor)
    body = body.replace('href="Main.dc.html#atolye"', 'href="index.html#atolye"').replace('href="Main.dc.html#teklif"', 'href="index.html#teklif"').replace('href="Main.dc.html"', 'href="index.html"')
    body = body.replace('href="Imece.dc.html"', 'href="imece.html"').replace('href="Yasal.dc.html"', 'href="yasal.html#kvkk"')
    def sub(a, b, n=1):
        nonlocal body
        assert body.count(a) >= n, a
        body = body.replace(a, b, n)
    # Gerçek sayılar ve ad
    sub('>M</span>', '>{{ini}}</span>', 2)
    sub('color:#F0D080">42</span>', 'color:#F0D080">{{puan}}</span>')
    sub('line-height:1">2</div><div style="margin-top:6px;font-size:16px;color:rgba(242,244,241,.65)">{{tx.k8}}', 'line-height:1">{{nOffer}}</div><div style="margin-top:6px;font-size:16px;color:rgba(242,244,241,.65)">{{tx.k8}}')
    sub('line-height:1">1</div><div style="margin-top:6px;font-size:16px;color:rgba(242,244,241,.65)">{{tx.k9}}', 'line-height:1">{{nDone}}</div><div style="margin-top:6px;font-size:16px;color:rgba(242,244,241,.65)">{{tx.k9}}')
    sub('line-height:1">2</div><div style="margin-top:6px;font-size:16px;color:rgba(242,244,241,.65)">{{tx.k10}}', 'line-height:1">{{nRun}}</div><div style="margin-top:6px;font-size:16px;color:rgba(242,244,241,.65)">{{tx.k10}}')
    sub('Mert Yılmaz', '{{adSoyad}}')
    # Teklif kutusu yalnız teklif varsa (teklifler şimdilik e-postayla geliyor)
    i = body.index('<div style="margin-top:44px', body.index('{{tests}}'))
    j = body.index('</article>', i) + len('</article>')
    body = body[:i] + '<sc-if value="{{hasOffer}}" hint-placeholder-val="{{ false }}">' + body[i:j] + '</sc-if>' + body[j:]
    # İmece'deki testlerin: uygulama logosu varsa gerçek görsel, yoksa baş harf yedeği
    sub('<span aria-hidden="true" style="width:44px;height:44px;border-radius:12px;background:{{d.col}};color:#fff;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:20px;font-weight:700">{{d.L}}</span>',
        '<sc-if value="{{d.img}}" hint-placeholder-val="{{ false }}"><img src="{{d.ic}}" alt="" width="44" height="44" style="flex:none;width:44px;height:44px;border-radius:23%;object-fit:cover;display:block"></sc-if><sc-if value="{{d.letter}}" hint-placeholder-val="{{ true }}"><span aria-hidden="true" style="flex:none;width:44px;height:44px;border-radius:23%;background:{{d.col}};color:#fff;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:20px;font-weight:700">{{d.L}}</span></sc-if>')
    # Veri düğmeleri: e-postayla talep
    sub('<button type="button" style="height:46px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(242,244,241,.4)', '<button type="button" onClick="{{askData}}" style="height:46px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(242,244,241,.4)')
    sub('<button type="button" style="height:46px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(248,113,113,.55)', '<button type="button" onClick="{{askDelete}}" style="height:46px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(248,113,113,.55)')
    # Telefonda puan kartı düğmeleri alt satıra kayar (taşma olmasın)
    body = body.replace('<div style="display:flex;align-items:center;gap:24px;padding:20px 24px;border-radius:16px;background:linear-gradient(135deg,rgba(233,185,73,.14)', '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px 24px;padding:20px 24px;border-radius:16px;background:linear-gradient(135deg,rgba(233,185,73,.14)', 1)
    # Yönetim paneli düğmesi puan kartının altında (yalnız yönetici)
    i7 = body.index('{{tx.k7}}</a>') + len('{{tx.k7}}</a>')
    body = body[:i7] + '<a href="gelistirici.html" style="display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:999px;border:1.5px solid rgba(242,244,241,.35);color:#F2F4F1;font-family:\'Bricolage Grotesque\',sans-serif;font-weight:600;font-size:15px;text-decoration:none">Geliştirici paneli</a><a href="itiraz.html" style="display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:999px;border:1.5px solid rgba(242,244,241,.35);color:#F2F4F1;font-family:\'Bricolage Grotesque\',sans-serif;font-weight:600;font-size:15px;text-decoration:none">İtirazlar</a><sc-if value="{{yon}}" hint-placeholder-val="{{ false }}"><a href="yonetim.html" style="display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:999px;background:#10B981;color:#04261A;font-family:\'Bricolage Grotesque\',sans-serif;font-weight:600;font-size:15px;text-decoration:none">Yönetim paneli</a></sc-if>' + body[i7:]
    # Çıkış düğmesi ve Telegram bölümü (Ayarlar > Bildirimler'in hemen altı)
    sub('<h3 ', '<h3 ', 1)
    tg_banner = (
        '<sc-if value="{{tgBanner}}" hint-placeholder-val="{{ false }}">'
        '<div style="margin-top:20px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 20px;padding:14px 18px;border-radius:14px;background:rgba(42,171,238,.09);border:1px solid rgba(42,171,238,.28)">'
        '<div style="display:flex;align-items:center;gap:10px;font-size:15px;color:rgba(242,244,241,.85)">'
        '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style="flex:none"><circle cx="12" cy="12" r="12" fill="#2AABEE"/><path fill="#fff" d="M5.4 11.8l11.3-4.4c.5-.2 1 .1.8.9l-1.9 9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-2.9 5.3-4.8c.2-.2 0-.3-.3-.1l-6.6 4.1-2.8-.9c-.6-.2-.6-.6.1-.9z"/></svg>'
        '<span>{{tgBanTxt}}</span></div>'
        '<button type="button" onClick="{{goTelegram}}" style="height:38px;padding:0 16px;border-radius:999px;border:0;background:#2AABEE;color:#04121C;font-family:\'Bricolage Grotesque\',sans-serif;font-size:14px;font-weight:600;cursor:pointer">{{tgBanBtn}}</button>'
        '</div></sc-if>'
    )
    i_stat = body.index('<div style="margin-top:44px', body.index('{{tx.k10}}'))
    body = body[:i_stat] + tg_banner + body[i_stat:]

    tg_section = (
        '<section id="telegram" style="margin-top:28px;padding-top:24px;border-top:1px solid rgba(242,244,241,.12)">'
        '<h3 style="margin:0;font-family:\'Bricolage Grotesque\',sans-serif;font-size:20px;font-weight:600;display:flex;align-items:center;gap:10px">'
        '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" style="flex:none"><circle cx="12" cy="12" r="12" fill="#2AABEE"/><path fill="#fff" d="M5.4 11.8l11.3-4.4c.5-.2 1 .1.8.9l-1.9 9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-2.9 5.3-4.8c.2-.2 0-.3-.3-.1l-6.6 4.1-2.8-.9c-.6-.2-.6-.6.1-.9z"/></svg>'
        'Telegram</h3>'
        '<sc-if value="{{tgUnlinked}}" hint-placeholder-val="{{ false }}">'
        '<p style="margin:10px 0 0;font-size:16px;line-height:1.55;color:rgba(242,244,241,.68);max-width:560px">{{tgDesc}}</p>'
        '<div style="margin-top:18px"><button type="button" disabled="{{tgBusy}}" onClick="{{tgConnect}}" style="display:inline-flex;align-items:center;gap:10px;height:46px;padding:0 22px;border-radius:999px;border:0;background:#2AABEE;color:#04121C;font-family:\'Bricolage Grotesque\',sans-serif;font-size:15px;font-weight:600;cursor:pointer">{{tgBtn}}</button></div>'
        '</sc-if>'
        '<sc-if value="{{tgWaiting}}" hint-placeholder-val="{{ false }}">'
        '<div style="margin-top:14px;display:flex;align-items:flex-start;gap:14px;padding:18px;border-radius:16px;background:rgba(42,171,238,.08);border:1px solid rgba(42,171,238,.3)">'
        '<span aria-hidden="true" style="margin-top:6px;flex:none;width:12px;height:12px;border-radius:50%;background:#2AABEE;box-shadow:0 0 0 6px rgba(42,171,238,.18)"></span>'
        '<div style="min-width:0"><div style="font-family:\'Bricolage Grotesque\',sans-serif;font-size:17px;font-weight:600">{{tgWaitTitle}}</div>'
        '<div style="margin-top:4px;font-size:15px;line-height:1.5;color:rgba(242,244,241,.7)">{{tgWaitSub}}</div>'
        '<div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:10px">'
        '<a href="{{tgUrl}}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;height:40px;padding:0 18px;border-radius:999px;background:#2AABEE;color:#04121C;font-family:\'Bricolage Grotesque\',sans-serif;font-size:14px;font-weight:600;text-decoration:none">{{tgReopen}}</a>'
        '<button type="button" onClick="{{tgCancel}}" style="height:40px;padding:0 18px;border-radius:999px;border:1.5px solid rgba(242,244,241,.35);background:transparent;color:#F2F4F1;font-family:\'Bricolage Grotesque\',sans-serif;font-size:14px;font-weight:600;cursor:pointer">{{tgCancelL}}</button>'
        '</div></div></div>'
        '</sc-if>'
        '<sc-if value="{{tgLinked}}" hint-placeholder-val="{{ false }}">'
        '<div style="margin-top:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">'
        '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:16px"><span style="color:#34D399">●</span><span>{{tgLinkedLbl}}</span><strong style="font-family:\'Bricolage Grotesque\',sans-serif">{{tgHandle}}</strong><span style="color:rgba(242,244,241,.5)">{{tgSince}}</span></div>'
        '<button type="button" onClick="{{tgAskUnlink}}" style="height:40px;padding:0 18px;border-radius:999px;border:1.5px solid rgba(248,113,113,.55);background:transparent;color:#FCA5A5;font-family:\'Bricolage Grotesque\',sans-serif;font-size:14px;font-weight:600;cursor:pointer">{{tgUnlinkBtn}}</button>'
        '</div>'
        '<div style="margin-top:8px">'
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:20px;padding:16px 0;border-bottom:1px solid rgba(242,244,241,.08)"><div><div style="font-size:18px">{{tgHatT}}</div><div style="margin-top:2px;font-size:15px;color:rgba(242,244,241,.55)">{{tgHatD}}</div></div><button type="button" role="switch" aria-checked="{{tgHatOn}}" aria-label="{{tgHatT}}" onClick="{{tgFlipHat}}" style="{{tgHatTrack}}"><span style="{{tgHatKnob}}"></span></button></div>'
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:20px;padding:16px 0;border-bottom:1px solid rgba(242,244,241,.08)"><div><div style="font-size:18px">{{tgOnayT}}</div><div style="margin-top:2px;font-size:15px;color:rgba(242,244,241,.55)">{{tgOnayD}}</div></div><button type="button" role="switch" aria-checked="{{tgOnayOn}}" aria-label="{{tgOnayT}}" onClick="{{tgFlipOnay}}" style="{{tgOnayTrack}}"><span style="{{tgOnayKnob}}"></span></button></div>'
        '</div>'
        '<div style="margin-top:12px;font-size:14px;line-height:1.5;color:rgba(242,244,241,.52)">{{tgAlwaysNote}}</div>'
        '</sc-if>'
        '</section>'
    )
    tg_modal = (
        '<sc-if value="{{tgConfirm}}" hint-placeholder-val="{{ false }}">'
        '<div class="cm-back" style="position:fixed;inset:0;z-index:95;background:rgba(4,8,16,.72);display:flex;align-items:center;justify-content:center;padding:20px">'
        '<div role="dialog" aria-modal="true" class="cm-card" style="width:100%;max-width:440px;padding:26px;border-radius:18px;background:#0F1B30;border:1px solid rgba(242,244,241,.14);color:#F2F4F1">'
        '<div style="font-family:\'Bricolage Grotesque\',sans-serif;font-size:21px;font-weight:600">{{tgConfTitle}}</div>'
        '<p style="margin:10px 0 0;font-size:15px;line-height:1.55;color:rgba(242,244,241,.72)">{{tgConfBody}}</p>'
        '<div style="margin-top:20px;display:flex;flex-wrap:wrap;gap:10px">'
        '<button type="button" disabled="{{tgBusy}}" onClick="{{tgDoUnlink}}" style="height:42px;padding:0 20px;border-radius:999px;border:0;background:#F87171;color:#2A0A0A;font-family:\'Bricolage Grotesque\',sans-serif;font-size:14px;font-weight:600;cursor:pointer">{{tgConfYes}}</button>'
        '<button type="button" onClick="{{tgCloseUnlink}}" style="height:42px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(242,244,241,.35);background:transparent;color:#F2F4F1;font-family:\'Bricolage Grotesque\',sans-serif;font-size:14px;font-weight:600;cursor:pointer">{{tgCancelL}}</button>'
        '</div></div></div></sc-if>'
    )
    k = body.index('{{tx.k36}}')
    k = body.rindex('<section', 0, k)
    body = body[:k] + tg_section + '<p style="margin:24px 0 24px"><button type="button" onClick="{{signOut}}" class="lnk" style="border:0;background:none;color:rgba(242,244,241,.8);font:inherit;font-size:16px;cursor:pointer;padding:0">{{outL}}</button></p>' + body[k:]
    i_toast = body.index('<sc-if value="{{toastOn}}"')
    body = body[:i_toast] + tg_modal + body[i_toast:]
    extra = r"""
class Page extends Component {
  componentDidMount() {
    try { const l = localStorage.getItem('erkam-lang'); if (l === 'en' || l === 'tr') this.setState({ lang: l }); } catch (e) {}
    if (location.hash === '#telegram') this.setState({ tab: 'ayar' });
    this._onVis = () => { if (!document.hidden && this.state.tgWait) this.checkTg(); };
    document.addEventListener('visibilitychange', this._onVis);
    window.addEventListener('focus', this._onVis);
    Erkam.onChange(async (a) => {
      if (!a.user) { location.replace('giris.html?sonra=' + encodeURIComponent(location.pathname.slice(1) + location.hash)); return; }
      const p = a.profile || {};
      const wasWait = !!this.state.tgWait;
      const nowLinked = !!p.telegram_id;
      const patch = { me: a.user, pr: p, notif: { mail: p.hatirlatma !== false, news: false } };
      if (wasWait && nowLinked) {
        this.stopTgPoll();
        patch.tgWait = null;
        this.toast(this.state.lang === 'en' ? 'Telegram connected!' : 'Telegram bağlandı!');
      }
      this.setState(patch);
      const r = await Erkam.sb.from('test_members').select('durum,kazanilan,test:tests(durum,baslangic,app:apps(ad,simge))').eq('uye', a.user.id);
      this.setState({ my: r.data || [] });
    });
  }
  componentWillUnmount() {
    super.componentWillUnmount();
    this.stopTgPoll();
    if (this._onVis) {
      document.removeEventListener('visibilitychange', this._onVis);
      window.removeEventListener('focus', this._onVis);
    }
  }
  stopTgPoll() {
    clearInterval(this._tgTick); clearInterval(this._tgPoll);
    this._tgTick = null; this._tgPoll = null;
  }
  async checkTg() {
    try { await Erkam.refresh(); } catch (e) {}
  }
  async startTg() {
    if (this.state.tgBusy) return;
    this.setState({ tgBusy: true });
    try {
      const d = await Erkam.rpc('telegram_kod_olustur');
      const url = 'https://t.me/' + (d.bot || 'ErkamImeceBot') + '?start=' + encodeURIComponent(d.kod);
      const exp = new Date(d.bitis).getTime();
      this.setState({ tgBusy: false, tgWait: { url, exp }, tgNow: Date.now() });
      window.open(url, '_blank', 'noopener,noreferrer');
      this.stopTgPoll();
      this._tgTick = setInterval(() => {
        const w = this.state.tgWait;
        if (!w) { this.stopTgPoll(); return; }
        if (Date.now() >= w.exp) { this.stopTgPoll(); this.setState({ tgWait: null }); return; }
        this.setState({ tgNow: Date.now() });
      }, 1000);
      this._tgPoll = setInterval(() => this.checkTg(), 4000);
    } catch (e) {
      this.setState({ tgBusy: false });
      this.toast(Erkam.msg(e));
    }
  }
  async flipTg(key) {
    const p = this.state.pr; if (!p) return;
    const hat = key === 'hat' ? !(p.tg_hatirlatma !== false) : (p.tg_hatirlatma !== false);
    const onay = key === 'onay' ? !(p.tg_onay !== false) : (p.tg_onay !== false);
    this.setState({ pr: Object.assign({}, p, { tg_hatirlatma: hat, tg_onay: onay }) });
    try {
      await Erkam.rpc('telegram_ayar', { p_hatirlatma: hat, p_onay: onay });
    } catch (e) {
      this.setState({ pr: p });
      this.toast(Erkam.msg(e));
    }
  }
  async unlinkTg() {
    if (this.state.tgBusy) return;
    this.setState({ tgBusy: true });
    try {
      await Erkam.rpc('telegram_kaldir');
      this.stopTgPoll();
      const pr = Object.assign({}, this.state.pr || {}, { telegram_id: null, telegram_ad: null, telegram_bagli_at: null });
      this.setState({ pr, tgBusy: false, tgConfirm: false, tgWait: null });
      this.toast(this.state.lang === 'en' ? 'Telegram unlinked.' : 'Telegram bağlantısı kaldırıldı.');
    } catch (e) {
      this.setState({ tgBusy: false });
      this.toast(Erkam.msg(e));
    }
  }
  setState(p) {
    if (p && p.lang) { try { localStorage.setItem('erkam-lang', p.lang); } catch (e) {} document.documentElement.lang = p.lang; }
    if (p && p.notif && this.state.pr && p.notif.mail !== this.state.notif.mail) {
      const pr = this.state.pr;
      Erkam.rpc('profil_guncelle', { p_ad: pr.ad, p_dil: pr.dil, p_saat_dilimi: pr.saat_dilimi, p_hatirlatma: p.notif.mail }).catch((e) => this.toast(Erkam.msg(e)));
    }
    return super.setState(p);
  }
  toast(m) { super.setState({ toast: true, toastMsg: m }); clearTimeout(this._to); this._to = setTimeout(() => super.setState({ toast: false }), 4000); }
  renderVals() {
    const v = super.renderVals();
    const s = this.state, en = s.lang === 'en', T = (a, b) => en ? b : a;
    const u = s.me || {}, p = s.pr || {}, mail = u.email || '';
    const ad = p.ad || mail.split('@')[0] || '';
    const google = ((u.app_metadata || {}).provider) === 'google';
    v.tx = Object.assign({}, v.tx, {
      k3: T('Merhaba, ', 'Hi, ') + (ad.split(' ')[0] || ''),
      k4: T(mail + ' ile giriş yaptın', 'Signed in as ' + mail),
      k34: (google ? T('Google hesabı, ', 'Google account, ') : T('E-posta, ', 'Email, ')) + mail
    });
    v.adSoyad = ad; v.ini = (ad[0] || '?').toLocaleUpperCase('tr');
    v.puan = String(p.puan == null ? 0 : p.puan);
    const my = s.my || [];
    v.nOffer = '0'; v.hasOffer = false; v.offers = []; v.o0 = { steps: [] };
    v.nDone = String(my.filter((m) => m.durum === 'bitirdi').length);
    const run = my.filter((m) => m.test && (m.durum === 'aktif' || m.durum === 'kayitli' || m.durum === 'yedek'));
    v.nRun = String(run.length);
    const COLS = ['#2563EB', '#C2410C', '#7C3AED', '#0E7490', '#15803D', '#B45309'];
    v.tests = run.map((m, i) => {
      const n = (m.test.app && m.test.app.ad) || '';
      const ic = Erkam.simgeUrl(m.test.app && m.test.app.simge);
      const d = m.test.baslangic ? Math.min(14, Math.max(1, Math.floor((Date.now() - new Date(m.test.baslangic)) / 864e5) + 1)) : 0;
      return { n, ic, img: !!ic, letter: !ic, dev: m.durum === 'yedek' ? T('Yedektesin', 'You are a spare') : (d ? T('Test sürüyor', 'Test running') : T('15 kişi bekleniyor', 'Waiting for 15 people')),
        col: COLS[i % COLS.length], L: (n[0] || '?').toLocaleUpperCase('tr'), pct: Math.round(d / 14 * 100) + '%',
        day: d ? T('14 günün ' + d + '. günü', 'Day ' + d + ' of 14') : T('Henüz başlamadı', 'Not started yet'),
        held: T(m.kazanilan + ' puan kazandın', m.kazanilan + ' points earned') };
    });
    // Telegram durumu ve metinleri
    const linked = !!p.telegram_id;
    const wait = !linked && s.tgWait && Date.now() < s.tgWait.exp ? s.tgWait : null;
    const remSec = wait ? Math.max(0, Math.ceil((wait.exp - Date.now()) / 1000)) : 0;
    const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    const ss = String(remSec % 60).padStart(2, '0');
    const sw = (on) => ({
      track: 'position:relative;flex:none;width:52px;height:30px;border-radius:999px;border:0;cursor:pointer;transition:background .2s;background:' + (on ? '#10B981' : 'rgba(242,244,241,.18)'),
      knob: 'position:absolute;top:3px;left:' + (on ? 25 : 3) + 'px;width:24px;height:24px;border-radius:50%;background:#F2F4F1;transition:left .2s;box-shadow:0 2px 6px rgba(0,0,0,.3)'
    });
    const hatOn = p.tg_hatirlatma !== false;
    const onayOn = p.tg_onay !== false;
    const hatSw = sw(hatOn), onaySw = sw(onayOn);
    let sinceTxt = '';
    if (p.telegram_bagli_at) {
      try {
        const dt = new Intl.DateTimeFormat(en ? 'en-GB' : 'tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(p.telegram_bagli_at));
        sinceTxt = en ? '· since ' + dt : '· ' + dt + '’dan beri';
      } catch (e) {}
    }
    v.tgBanner = !!(s.pr && !linked);
    v.tgBanTxt = T('Hatırlatmaları kaçırma — kanıt ve puan bildirimlerini Telegram’dan al.', 'Don’t miss reminders — get proof & point alerts on Telegram.');
    v.tgBanBtn = T('Telegram’a bağla →', 'Connect Telegram →');
    v.goTelegram = () => { this.setState({ tab: 'ayar' }); setTimeout(() => { const el = document.getElementById('telegram'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); };
    v.tgLinked = linked;
    v.tgWaiting = !!wait;
    v.tgUnlinked = !linked && !wait;
    v.tgBusy = !!s.tgBusy;
    v.tgDesc = T('Akşam hatırlatması, kanıt sonuçları, puan durumu, test başlıyor ve sıra geldi bildirimleri Telegram’dan gelsin. Telefon numaran bize gelmez; bağlantıyı istediğin an kaldırabilirsin.', 'Get the evening reminder, proof results, points updates, test-starting and your-turn alerts on Telegram. We never see your phone number; you can unlink any time.');
    v.tgBtn = s.tgBusy ? T('Bağlantı hazırlanıyor…', 'Preparing link…') : T('Telegram’a bağla', 'Connect Telegram');
    v.tgConnect = () => this.startTg();
    v.tgUrl = wait ? wait.url : '#';
    v.tgWaitTitle = T('Telegram’da “Başlat”a bas', 'Tap “Start” in Telegram');
    v.tgWaitSub = T('Bağlantı tek kullanımlık ve 15 dakika geçerli · kalan ' + mm + ':' + ss + '. Bağlanınca bu sayfa kendiliğinden güncellenir.', 'The link is single-use and valid for 15 minutes · ' + mm + ':' + ss + ' left. This page updates automatically once linked.');
    v.tgReopen = T('Telegram’ı yeniden aç', 'Open Telegram again');
    v.tgCancelL = T('Vazgeç', 'Cancel');
    v.tgCancel = () => { this.stopTgPoll(); this.setState({ tgWait: null }); };
    v.tgLinkedLbl = T('Bağlı:', 'Linked:');
    v.tgHandle = p.telegram_ad || ('#' + String(p.telegram_id || ''));
    v.tgSince = sinceTxt;
    v.tgUnlinkBtn = T('Bağlantıyı kaldır', 'Unlink');
    v.tgAskUnlink = () => this.setState({ tgConfirm: true });
    v.tgCloseUnlink = () => this.setState({ tgConfirm: false });
    v.tgDoUnlink = () => this.unlinkTg();
    v.tgConfirm = !!s.tgConfirm;
    v.tgConfTitle = T('Telegram bağlantısı kaldırılsın mı?', 'Unlink Telegram?');
    v.tgConfBody = T('Bot artık sana mesaj göndermez. E-postalar gelmeye devam eder. İstediğin zaman yeniden bağlayabilirsin.', 'The bot will stop messaging you. Emails keep coming. You can reconnect any time.');
    v.tgConfYes = T('Kaldır', 'Unlink');
    v.tgHatT = T('Akşam hatırlatması (20:00)', 'Evening reminder (20:00)');
    v.tgHatD = T('O gün kanıt yüklemediysen', 'If you haven’t uploaded that day’s proof');
    v.tgHatOn = hatOn ? 'true' : 'false';
    v.tgHatTrack = hatSw.track; v.tgHatKnob = hatSw.knob;
    v.tgFlipHat = () => this.flipTg('hat');
    v.tgOnayT = T('Kanıt onaylandı, +1 puan', 'Proof approved, +1 point');
    v.tgOnayD = T('Her onaylı günde kısa mesaj', 'A short message for each approved day');
    v.tgOnayOn = onayOn ? 'true' : 'false';
    v.tgOnayTrack = onaySw.track; v.tgOnayKnob = onaySw.knob;
    v.tgFlipOnay = () => this.flipTg('onay');
    v.tgAlwaysNote = T('Kanıt reddi, testten çıkarılma, test başlıyor/bitti ve sıra bildirimleri her zaman gelir.', 'Rejections, removals, test start/end and queue alerts always come through.');

    v.outL = T('Çıkış yap', 'Sign out');
    v.yon = !!(this.state.pr && this.state.pr.rol === 'yonetici');
    v.signOut = () => Erkam.signOut();
    const req = (konu) => { location.href = 'mailto:erkamsocialmedya@gmail.com?subject=' + encodeURIComponent(konu) + '&body=' + encodeURIComponent(T('Hesap e-postam: ', 'My account email: ') + mail); };
    v.askData = () => req(T('Verilerimin kopyası', 'Copy of my data'));
    v.askDelete = () => req(T('Hesabımı silin', 'Delete my account'));
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
"""
    page('hesap.html', 'Hesabım — Erkam', 'Erkam hesabın: İmece puanın, testlerin ve ayarların.', helmet, body, script, extra, pre=AUTH)


def build_imece():
    helmet, body, script = split(SRC / 'Imece.dc.html')
    for a, b in [('href="Main.dc.html#atolye"', 'href="index.html#atolye"'), ('href="Main.dc.html"', 'href="index.html"'),
                 ('href="Hesap.dc.html"', 'href="hesap.html"'), ('href="Imece.dc.html"', 'href="imece.html"'),
                 ('href="ImeceEposta.dc.html"', 'href="hesap.html"'), ('href="Yasal.dc.html"', 'href="yasal.html#imece"')]:
        body = body.replace(a, b)

    def sub(a, b, n=1):
        nonlocal body
        assert body.count(a) >= n, a
        body = body.replace(a, b, n)

    def wrap_article(marker, cond):
        nonlocal body
        i = body.index(marker)
        s = body.rindex('<article', 0, i)
        e = body.index('</article>', i) + len('</article>')
        body = body[:s] + '<sc-if value="{{%s}}" hint-placeholder-val="{{ false }}">' % cond + body[s:e] + '</sc-if>' + body[e:]

    helmet = helmet.replace('</style>', '.shot-btn{transition:transform .2s,box-shadow .2s}.shot-btn:hover{transform:translateY(-2px);box-shadow:0 12px 28px rgba(10,18,32,.24) !important}</style>', 1)
    sub('>M</a>', '>{{meIni}}</a>')
    # Vitrin, detay çekmecesi ve Testlerim: uygulama logosu varsa gerçek <img>, yoksa baş harf yedeği
    sub('<span aria-hidden="true" style="flex:none;width:60px;height:60px;border-radius:23%;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:28px;font-weight:700;color:#FFFFFF;background:{{a.col}}">{{a.L}}</span>',
        '<sc-if value="{{a.img}}" hint-placeholder-val="{{ false }}"><img src="{{a.ic}}" alt="" width="60" height="60" style="flex:none;width:60px;height:60px;border-radius:23%;object-fit:cover;display:block;box-shadow:0 6px 18px rgba(10,18,32,.14),0 0 0 1px rgba(10,18,32,.06)"></sc-if><sc-if value="{{a.letter}}" hint-placeholder-val="{{ true }}"><span aria-hidden="true" style="flex:none;width:60px;height:60px;border-radius:23%;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:28px;font-weight:700;color:#FFFFFF;background:{{a.col}}">{{a.L}}</span></sc-if>')
    sub('<img src="{{ap.ic}}" alt="" width="80" height="80" style="flex:none;width:80px;height:80px;border-radius:23%;box-shadow:0 12px 28px rgba(10,18,32,.18)">',
        '<img src="{{ap.ic}}" alt="" width="80" height="80" style="flex:none;width:80px;height:80px;border-radius:23%;object-fit:cover;display:block;box-shadow:0 12px 28px rgba(10,18,32,.18)">')
    sub('{{ap.d}} · {{ap.c}}', '{{ap.meta}}')
    sub('<div style="margin-top:24px;display:flex;gap:10px;overflow-x:auto;padding-bottom:4px">\n      <span style="flex:none;width:118px;height:236px;border-radius:16px;background:{{ap.sh1}}"></span><span style="flex:none;width:118px;height:236px;border-radius:16px;background:{{ap.sh2}}"></span><span style="flex:none;width:118px;height:236px;border-radius:16px;background:{{ap.sh3}}"></span>\n    </div>',
        '<sc-if value="{{ap.hasShots}}" hint-placeholder-val="{{ false }}"><div style="margin-top:24px"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:10px"><h3 style="margin:0;font-family:\'Bricolage Grotesque\',sans-serif;font-size:17px;font-weight:600;color:#0A1220">{{shotsTitle}}</h3><span style="font-size:13px;color:rgba(10,18,32,.55);font-family:\'Bricolage Grotesque\',sans-serif">{{shotsHint}}</span></div><div class="shot-strip" style="display:flex;gap:12px;overflow-x:auto;max-width:100%;padding:2px 2px 8px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch"><sc-for list="{{ap.shots}}" as="sh" hint-placeholder-count="3"><button type="button" class="shot-btn" onClick="{{sh.open}}" aria-label="{{sh.aria}}" style="flex:none;padding:5px;border:0;border-radius:20px;background:#0A1220;box-shadow:0 8px 22px rgba(10,18,32,.16),inset 0 0 0 1px rgba(255,255,255,.12);cursor:pointer;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center"><span aria-hidden="true" style="width:28px;height:3px;border-radius:2px;background:rgba(242,244,241,.22);margin:1px 0 4px"></span><span style="display:block;width:118px;aspect-ratio:9/19;border-radius:14px;overflow:hidden;background:#111B2E"><img src="{{sh.u}}" alt="{{sh.alt}}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"></span></button></sc-for></div></div></sc-if>')
    sub('<span aria-hidden="true" style="flex:none;width:52px;height:52px;border-radius:23%;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:24px;font-weight:700;color:#FFFFFF;background:{{m.col}}">{{m.L}}</span>',
        '<sc-if value="{{m.img}}" hint-placeholder-val="{{ false }}"><img src="{{m.ic}}" alt="" width="52" height="52" style="flex:none;width:52px;height:52px;border-radius:23%;object-fit:cover;display:block;box-shadow:0 4px 12px rgba(10,18,32,.12)"></sc-if><sc-if value="{{m.letter}}" hint-placeholder-val="{{ true }}"><span aria-hidden="true" style="flex:none;width:52px;height:52px;border-radius:23%;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:24px;font-weight:700;color:#FFFFFF;background:{{m.col}}">{{m.L}}</span></sc-if>')
    # Uygulama ekle formu: zorunlu simge seçici, alanlara kimlik, örnek değerleri kaldır
    sub('<div style="flex:none;display:flex;flex-direction:column;gap:8px"><span style="font-family:\'Bricolage Grotesque\',sans-serif;font-size:15px;font-weight:600">{{tx.k42}}</span><button type="button" style="width:120px;height:120px;border-radius:23%;border:1.5px dashed rgba(10,18,32,.35);background:#F7F8F6;color:rgba(10,18,32,.7);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;font-family:\'Bricolage Grotesque\',sans-serif;font-size:14px"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>512×512</button></div>',
        '<div style="flex:none;display:flex;flex-direction:column;gap:8px"><span style="font-family:\'Bricolage Grotesque\',sans-serif;font-size:15px;font-weight:600">{{tx.k42}} <span style="font-weight:500;color:#047857">{{iconReq}}</span></span><button id="f-icon-btn" type="button" onClick="{{pickIcon}}" aria-label="{{iconAria}}" style="position:relative;overflow:hidden;padding:0;width:120px;height:120px;border-radius:23%;{{iconBtnSt}};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;font-family:\'Bricolage Grotesque\',sans-serif;font-size:14px"><sc-if value="{{hasIcon}}" hint-placeholder-val="{{ false }}"><img src="{{iconPrev}}" alt="" width="120" height="120" style="width:100%;height:100%;object-fit:cover;display:block"></sc-if><sc-if value="{{noIcon}}" hint-placeholder-val="{{ true }}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg><span>192×192</span></sc-if></button><sc-if value="{{hasIcon}}" hint-placeholder-val="{{ false }}"><button type="button" onClick="{{pickIcon}}" style="border:0;background:transparent;padding:0;color:#047857;font-family:\'Bricolage Grotesque\',sans-serif;font-size:13px;font-weight:600;cursor:pointer;text-align:left">{{iconChg}}</button></sc-if></div>')
    sub('<span aria-hidden="true" style="flex:none;width:64px;height:64px;border-radius:23%;background:#2563EB;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:30px;font-weight:700">H</span>',
        '<sc-if value="{{hasIcon}}" hint-placeholder-val="{{ false }}"><img src="{{iconPrev}}" alt="" width="64" height="64" style="flex:none;width:64px;height:64px;border-radius:23%;object-fit:cover;display:block;box-shadow:0 6px 16px rgba(10,18,32,.14)"></sc-if><sc-if value="{{noIcon}}" hint-placeholder-val="{{ true }}"><span aria-hidden="true" style="flex:none;width:64px;height:64px;border-radius:23%;background:#2563EB;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-family:\'Bricolage Grotesque\',sans-serif;font-size:30px;font-weight:700">{{fL}}</span></sc-if>')
    sub('<input class="fld" type="text" placeholder="{{tx.a4}}"', '<input id="f-ad" class="fld" type="text" maxlength="60" value="{{fAd}}" placeholder="{{tx.a4}}"')
    sub('<textarea class="fld" rows="3" placeholder="{{tx.a6}}"', '<textarea id="f-soru" class="fld" rows="3" maxlength="200" placeholder="{{tx.a6}}"')
    sub('type="url" value="https://play.google.com/apps/testing/com.mehmetk.hesapdefteri"', 'id="f-opt" type="url" value="{{fOpt}}" placeholder="https://play.google.com/apps/testing/..."')
    sub('type="text" value="com.mehmetk.hesapdefteri"', 'id="f-pkg" type="text" value="{{fPkg}}" placeholder="com.ornek.uygulama"')
    sub('type="url" value="https://mehmetk.github.io/hesapdefteri/gizlilik"', 'id="f-giz" type="url" value="{{fGiz}}" placeholder="https://..."')
    i = body.index('<sc-if value="{{s3}}"'); j = body.index('<sc-if value="{{s4}}"')
    body = body[:i] + open(ROOT / 'src' / 'imece_s3.html', encoding='utf-8').read() + '\n\n      ' + body[j:]
    sub('<div style="display:flex;gap:12px;flex-wrap:wrap"><span style="width:96px;height:180px;border-radius:14px;background:linear-gradient(170deg,#1E3A5F,#0A1220)"></span><span style="width:96px;height:180px;border-radius:14px;background:linear-gradient(170deg,#0E7A5A,#06281F)"></span><button type="button" style="', '<div style="display:flex;gap:12px;flex-wrap:wrap"><sc-for list="{{refs}}" as="r"><span style="width:96px;height:180px;border-radius:14px;background:#0A1220 center/cover no-repeat;background-image:url({{r.u}});position:relative"><button type="button" onClick="{{r.del}}" aria-label="Sil" style="position:absolute;top:6px;right:6px;width:24px;height:24px;border-radius:12px;border:0;background:rgba(0,0,0,.6);color:#fff;cursor:pointer">×</button></span></sc-for><button type="button" onClick="{{pickRef}}" hidden="{{refFull}}" style="')
    body += '<input type="file" id="icon-file" accept="image/*" hidden><input type="file" id="own-file" accept="image/*" hidden><input type="file" id="ref-file" accept="image/*" multiple hidden>'
    sub('>Hesap Defteri</span><span', '>{{fAd}}</span><span')
    sub('>com.mehmetk.hesapdefteri</span>', '>{{fPkg}}</span>')
    # Testlerim
    sub('>2</dd>', '>{{nTests}}</dd>')
    sub('s***@gmail.com</span>', '{{maskMail}}</span>')
    wrap_article('>8/15<', 'never')
    wrap_article('{{tx.k102}}', 'hasMyApp')
    sub('<img src="/_blob/b706b63c8629d38ffc5a1c1279bbc6dc" alt="" width="56" height="56" style="flex:none;width:56px;height:56px;border-radius:23%">',
        '<sc-if value="{{myImg}}" hint-placeholder-val="{{ false }}"><img src="{{myIc}}" alt="" width="56" height="56" style="flex:none;width:56px;height:56px;border-radius:23%;object-fit:cover;display:block;box-shadow:0 6px 18px rgba(0,0,0,.3)"></sc-if><sc-if value="{{myNoImg}}" hint-placeholder-val="{{ true }}"><span aria-hidden="true" style="flex:none;width:56px;height:56px;border-radius:23%;background:#10B981;color:#0A1220;display:flex;align-items:center;justify-content:center;font:700 24px \'Bricolage Grotesque\',sans-serif">{{myL}}</span></sc-if>')
    sub('font-size:22px;font-weight:600">Erkam</span><span style="font-size:15px;color:rgba(242,244,241,.65)">{{tx.k102}}', 'font-size:22px;font-weight:600">{{myAd}}</span><span style="font-size:15px;color:rgba(242,244,241,.65)">{{myState}}')
    wrap_article('{{nx.ferS}}', 'never')
    # Kanıt: gerçek dosya seçimi ve cevap alanı
    sub('<input class="fld" type="text" placeholder="{{tx.a10}}"', '<input id="pf-cevap" class="fld" type="text" maxlength="200" placeholder="{{tx.a10}}"')
    sub('>Ekran_20261211_2014.jpg<', '>{{shotName}}<')
    sub('>20.14<', '>{{shotTime}}<')
    # Ekran görüntüsü ışık kutusu + hata / bilgi kutusu
    k = body.rindex('</div>')
    lb_html = (
        '<sc-if value="{{lbOpen}}" hint-placeholder-val="{{ false }}">'
        '<div id="shot-lb" class="dr-back" role="dialog" aria-modal="true" aria-label="{{lbAria}}" onClick="{{closeLb}}" style="position:fixed;inset:0;z-index:120;background:rgba(4,7,13,.86);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;box-sizing:border-box">'
        '<div onClick="{{lbStop}}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:min(440px,100%);color:#F2F4F1;font-family:\'Bricolage Grotesque\',sans-serif;font-size:15px;font-weight:600">'
        '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{lbTitle}}</span>'
        '<div style="display:flex;align-items:center;gap:8px;flex:none">'
        '<a href="{{lbUrl}}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;height:36px;padding:0 12px;border-radius:999px;background:rgba(242,244,241,.14);color:#F2F4F1;font-size:13px;font-weight:600;text-decoration:none">{{lbNewTab}}</a>'
        '<button type="button" onClick="{{closeLb}}" aria-label="{{tx.a11}}" style="width:36px;height:36px;border:0;border-radius:50%;background:rgba(242,244,241,.18);color:#F2F4F1;cursor:pointer;display:flex;align-items:center;justify-content:center"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
        '</div></div>'
        '<div onClick="{{lbStop}}" style="display:flex;align-items:center;justify-content:center;max-width:100%;max-height:calc(100vh - 150px)">'
        '<img src="{{lbUrl}}" alt="{{lbTitle}}" style="max-width:min(420px,calc(100vw - 40px));max-height:calc(100vh - 154px);width:auto;height:auto;border-radius:20px;box-shadow:0 24px 70px rgba(0,0,0,.55);background:#0A1220;display:block">'
        '</div>'
        '<sc-if value="{{lbMulti}}" hint-placeholder-val="{{ false }}">'
        '<div onClick="{{lbStop}}" style="display:flex;align-items:center;gap:12px;font-family:\'Bricolage Grotesque\',sans-serif;color:#F2F4F1">'
        '<button type="button" onClick="{{lbPrev}}" aria-label="{{lbPrevL}}" style="height:40px;padding:0 16px;border:0;border-radius:999px;background:rgba(242,244,241,.16);color:#F2F4F1;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer">←</button>'
        '<span style="font-size:14px;font-variant-numeric:tabular-nums;color:rgba(242,244,241,.85)">{{lbCount}}</span>'
        '<button type="button" onClick="{{lbNext}}" aria-label="{{lbNextL}}" style="height:40px;padding:0 16px;border:0;border-radius:999px;background:rgba(242,244,241,.16);color:#F2F4F1;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer">→</button>'
        '</div></sc-if>'
        '</div></sc-if>'
    )
    body = body[:k] + lb_html + '<sc-if value="{{errOn}}" hint-placeholder-val="{{ false }}"><div role="alert" style="position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:200;max-width:min(560px,calc(100% - 32px));padding:14px 18px;border-radius:14px;background:#0A1220;color:#F2F4F1;box-shadow:0 12px 40px rgba(0,0,0,.4);font-size:16px;line-height:1.5;{{errSt}}">{{errMsg}}</div></sc-if>' + body[k:]
    body += '<input type="file" id="pf-file" accept="image/*" hidden>'
    extra = r"""
const COLS = ['#2563EB', '#C2410C', '#7C3AED', '#0E7490', '#15803D', '#B45309', '#BE185D'];
const gunu = (b) => b ? Math.floor((Date.now() - new Date(b + 'T00:00:00+03:00')) / 864e5) + 1 : 0;
async function sha256(buf) { const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
async function kucultSimge(file) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const sx = Math.round((bmp.width - s) / 2), sy = Math.round((bmp.height - s) / 2);
  const c = document.createElement('canvas'); c.width = 192; c.height = 192;
  c.getContext('2d').drawImage(bmp, sx, sy, s, s, 0, 0, 192, 192);
  if (bmp.close) bmp.close();
  let q = 0.82, blob;
  do { blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', q)); q -= 0.1; } while (blob && blob.size > 25000 && q > 0.2);
  if (!blob) throw new Error('Simge okunamadı.');
  return { blob, type: blob.type || 'image/webp', sha: await sha256(await blob.arrayBuffer()) };
}
async function kucultOrnek(file) {
  const bmp = await createImageBitmap(file);
  const r = Math.min(1, 540 / bmp.width);
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  let q = 0.72, blob;
  do { blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', q)); q -= 0.1; } while (blob && blob.size > 70000 && q > 0.25);
  if (!blob) throw new Error('Görüntü okunamadı.');
  return { blob, sha: await sha256(await blob.arrayBuffer()) };
}
async function kucult(file) {
  const bmp = await createImageBitmap(file);
  const r = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  let q = 0.8, blob;
  do { blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', q)); q -= 0.15; } while (blob && blob.size > 150000 && q > 0.2);
  // Algısal özet (8x8 ortalama özeti): aynı ekranın tekrar gönderilmesini yakalar
  const s = document.createElement('canvas'); s.width = 8; s.height = 8; const g = s.getContext('2d'); g.drawImage(bmp, 0, 0, 8, 8);
  if (bmp.close) bmp.close();
  const px = g.getImageData(0, 0, 8, 8).data, gr = [];
  for (let i = 0; i < 64; i++) gr.push(px[i * 4] * .299 + px[i * 4 + 1] * .587 + px[i * 4 + 2] * .114);
  const ort = gr.reduce((a, b) => a + b, 0) / 64;
  let bits = ''; gr.forEach((v) => { bits += v > ort ? '1' : '0'; });
  const phash = BigInt('0b' + bits).toString(16).padStart(16, '0');
  return { blob, phash, sha: await sha256(await blob.arrayBuffer()) };
}
class Page extends Component {
  componentDidMount() {
    try { const l = localStorage.getItem('erkam-lang'); if (l === 'en' || l === 'tr') this.setState({ lang: l }); } catch (e) {}
    this.setState({ day: 14 });
    this.load();
    Erkam.onChange((a) => {
      if (a.profile && a.profile.bekleme) { location.replace('sira.html'); return; }
      this.setState({ user: a.user, prof: a.profile }); this.load();
    });
    const icf = document.getElementById('icon-file');
    icf.addEventListener('change', async () => {
      const file = icf.files && icf.files[0]; icf.value = '';
      if (!file) return;
      try {
        const k = await kucultSimge(file);
        if (this._icon && this._icon.u) try { URL.revokeObjectURL(this._icon.u); } catch (e) {}
        k.u = URL.createObjectURL(k.blob);
        this._icon = k;
        this.setState({ iconPrev: k.u });
      } catch (e) { this.err(this.state.lang === 'en' ? 'Could not read the icon image. Choose a PNG, JPG, or WebP file.' : 'Simge görseli okunamadı. PNG, JPG veya WebP bir görsel seç.'); }
    });
    const of = document.getElementById('own-file');
    of.addEventListener('change', async () => {
      const file = of.files && of.files[0]; of.value = '';
      if (!file) return;
      try { this._own = await kucult(file); this.setState({ ownName: file.name.slice(0, 40) }); } catch (e) { this.err('Görüntü okunamadı.'); }
    });
    const rf = document.getElementById('ref-file');
    rf.addEventListener('change', async () => {
      const fs = Array.from(rf.files || []); rf.value = '';
      this._refs = this._refs || [];
      for (const file of fs) { if (this._refs.length >= 4) break;
        try { const k = await kucultOrnek(file); k.u = URL.createObjectURL(k.blob); this._refs.push(k); } catch (e) { this.err('Görüntü okunamadı.'); } }
      this.setState({ nRef: this._refs.length });
    });
    const f = document.getElementById('pf-file');
    f.addEventListener('change', async () => {
      const file = f.files && f.files[0]; f.value = '';
      if (!file) return;
      try {
        this._shot = await kucult(file); this._shotAt = new Date(file.lastModified || Date.now());
        const d = this._shotAt;
        this.setState({ shot: true, shotName: file.name.slice(0, 40), shotTime: String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0') });
      } catch (e) { this.err('Görüntü okunamadı. Başka bir ekran görüntüsü dene.'); }
    });
    window.addEventListener('keydown', (e) => {
      const lb = this.state.lb;
      if (lb == null || lb < 0) return;
      const ap = COMM[this.state.dr - 6];
      const n = (ap && ap.shots && ap.shots.length) || 0;
      if (e.key === 'Escape') { this.setState({ lb: -1 }); }
      else if (e.key === 'ArrowRight' && n > 1) { this.setState({ lb: (lb + 1) % n }); }
      else if (e.key === 'ArrowLeft' && n > 1) { this.setState({ lb: (lb - 1 + n) % n }); }
    });
  }
  isMember() { return !!this.state.user; }
  err(m, ok) { super.setState({ errMsg: m, errOk: !!ok }); clearTimeout(this._e); this._e = setTimeout(() => super.setState({ errMsg: '' }), 5000); }
  async load() {
    const v = await Erkam.sb.rpc('imece_vitrin');
    const rows = v.data || [];
    let mem = [], my = null, prf = [];
    const u = this.state.user;
    if (u) {
      const m = await Erkam.sb.from('test_members').select('test,durum,kazanilan,geri_bildirim_tamam,sira').eq('uye', u.id);
      mem = m.data || [];
      const ids = mem.map((x) => x.test);
      const ex = ids.length ? (await Erkam.sb.from('tests').select('id,durum,baslangic,app:apps(ad,gunluk_soru,simge)').in('id', ids)).data || [] : [];
      mem.forEach((x) => { x.t = ex.find((t) => t.id === x.test) || {}; });
      const p = await Erkam.sb.from('proofs').select('test,gun,durum').eq('uye', u.id);
      prf = p.data || [];
      const a = await Erkam.sb.from('apps').select('id,ad,package_name,simge,sahiplik_kodu,sahiplik_onay,tests(id,durum,baslangic)').eq('sahip', u.id).order('created_at', { ascending: false }).limit(1);
      my = (a.data || [])[0] || null;
      if (my) { const t = (my.tests || []).find((x) => ['kayit', 'suruyor', 'durdu'].includes(x.durum)); my.test = t || null;
        if (my.test) { const c = rows.find((r) => r.test === my.test.id); my.kisi = c ? c.kisi : 0; } }
    }
    this.setState({ vit: rows, mem, my, prf });
  }
  renderVals() {
    const S = this.state, en = S.lang === 'en', T = (a, b) => en ? b : a;
    const rows = S.vit || [];
    // Vitrin verisini tasarımın beklediği biçime çevir
    COMM.length = 0;
    rows.forEach((r, i) => {
      const ic = Erkam.simgeUrl(r.simge);
      const shots = (Array.isArray(r.ornek_gorseller) ? r.ornek_gorseller : []).map((p) => Erkam.vitrinUrl(p)).filter(Boolean);
      COMM.push({ id: r.test, n: r.ad, d: r.gelistirici || 'Erkam', c: '', col: COLS[i % COLS.length], L: (r.ad[0] || '?').toLocaleUpperCase('tr'),
        ic, img: !!ic, letter: !ic, shots,
        t: r.durum === 'suruyor' ? 15 : r.kisi, day: Math.max(1, Math.min(14, gunu(r.baslangic))), what: r.gunluk_soru || T('Uygulamayı her gün aç, bir ekran görüntüsü yükle.', 'Open the app daily and upload a screenshot.') });
    });
    const mem = S.mem || [];
    const joined = {}; COMM.forEach((c, i) => { if (mem.some((m) => m.test === c.id)) joined[6 + i] = true; });
    this.state.joined = joined;
    const v = super.renderVals();
    v.cats = []; v.erkam = [];
    v.comm = (v.comm || []).filter((c) => c.n);
    const ap = COMM[S.dr - 6];
    const apShots = (ap && ap.shots || []).map((u, i) => ({
      u, alt: (ap ? ap.n : '') + ' — ' + T('Ekran görüntüsü ', 'Screenshot ') + (i + 1),
      aria: T('Ekran görüntüsünü büyüt: ', 'Enlarge screenshot: ') + (i + 1),
      open: () => this.setState({ lb: i })
    }));
    if (ap && v.ap) v.ap = Object.assign({}, v.ap, { ic: ap.ic, img: ap.img, letter: ap.letter, meta: ap.c ? ap.d + ' · ' + ap.c : ap.d, hasShots: apShots.length > 0, shots: apShots });
    else if (v.ap) v.ap = Object.assign({}, v.ap, { meta: v.ap.d || '', hasShots: false, shots: [] });
    v.shotsTitle = T('Uygulamadan ekran görüntüleri', 'App screenshots');
    v.shotsHint = T('Büyütmek için dokun', 'Tap to enlarge');
    const lbIdx = typeof S.lb === 'number' && S.lb >= 0 && S.lb < apShots.length ? S.lb : -1;
    v.lbOpen = lbIdx >= 0;
    v.lbUrl = lbIdx >= 0 ? apShots[lbIdx].u : '';
    v.lbTitle = lbIdx >= 0 ? ((ap ? ap.n : '') + ' · ' + (lbIdx + 1) + '/' + apShots.length) : '';
    v.lbAria = T('Ekran görüntüsü önizleme', 'Screenshot preview');
    v.lbNewTab = T('Yeni sekmede aç ↗', 'Open in new tab ↗');
    v.lbMulti = apShots.length > 1;
    v.lbCount = lbIdx >= 0 ? (lbIdx + 1) + ' / ' + apShots.length : '';
    v.lbPrevL = T('Önceki görsel', 'Previous screenshot');
    v.lbNextL = T('Sonraki görsel', 'Next screenshot');
    v.closeLb = () => this.setState({ lb: -1 });
    v.lbStop = (e) => { if (e && e.stopPropagation) e.stopPropagation(); };
    v.lbPrev = () => { if (apShots.length > 1) this.setState({ lb: (lbIdx - 1 + apShots.length) % apShots.length }); };
    v.lbNext = () => { if (apShots.length > 1) this.setState({ lb: (lbIdx + 1) % apShots.length }); };
    v.closeDr = () => this.setState({ dr: -1, lb: -1 });
    const u = S.user || {}, p = S.prof || {};
    const ad = p.ad || (u.email || '').split('@')[0] || '';
    v.meIni = (ad[0] || '?').toLocaleUpperCase('tr');
    v.puan = p.puan == null ? 0 : p.puan; v.puanLbl = v.puan + T(' puan', ' points'); v.puanAria = v.puan + T(' imece puanı', ' İmece points');
    v.trustV = '%' + (p.guven == null ? 100 : p.guven);
    const mail = u.email || ''; v.maskMail = mail ? mail[0] + '***@' + mail.split('@')[1] : '';
    v.remOnA = p.hatirlatma === false ? 'false' : 'true';
    v.toggleRem = () => Erkam.rpc('profil_guncelle', { p_ad: p.ad, p_dil: p.dil, p_saat_dilimi: p.saat_dilimi, p_hatirlatma: p.hatirlatma === false }).then(() => Erkam.refresh()).catch((e) => this.err(Erkam.msg(e)));
    v.remTrack = p.hatirlatma === false ? 'background:rgba(10,18,32,.2)' : 'background:#10B981'; v.remKnob = p.hatirlatma === false ? 'left:3px' : 'left:25px'; v.remDim = p.hatirlatma === false ? 'opacity:.45;pointer-events:none' : '';
    v.errOn = !!S.errMsg; v.errMsg = S.errMsg || ''; v.errSt = S.errOk ? 'background:#065F46' : '';
    // İmece Google Grubu: gerçek bağlantı (yeni sekmede açılır, döndüğünde onaylı sayılır)
    v.joinGroup = () => { window.open('https://groups.google.com/g/erkam-imece', '_blank', 'noopener'); this.setState({ g: 'ok' }); };
    v.kNext = () => {
      const ks = S.kstep;
      if (ks === 3) { location.href = 'giris.html?sonra=' + encodeURIComponent(location.pathname.slice(1) + location.hash); return; }
      return super.renderVals().kNext();
    };
    // Teste katıl
    v.join = () => {
      if (!S.user) { location.href = 'giris.html?sonra=' + encodeURIComponent(location.pathname.slice(1) + location.hash); return; }
      if (!S.consent) { this.setState({ consentWarn: true }); return; }
      if (!ap) return;
      Erkam.rpc('teste_katil', { p_test: ap.id })
        .then((d) => { this.setState({ consent: false }); this.err(d === 'yedek' ? T('Yedek olarak kaydoldun.', 'You joined as a spare.') : T('Kaydoldun. 15 kişi dolunca test başlar.', 'You’re in. The test starts at 15.'), true); this.load(); Erkam.refresh(); })
        .catch((e) => this.err(Erkam.msg(e)));
    };
    // Uygulama ekle
    const step = S.step, val = (id) => ((document.getElementById(id) || {}).value || '').trim();
    v.fAd = S.fAd || ''; v.fL = ((S.fAd || '')[0] || '?').toLocaleUpperCase('tr'); v.fOpt = S.fOpt || ''; v.fPkg = S.fPkg || ''; v.fGiz = S.fGiz || ''; v.kod = S.kod || '…';
    v.hasIcon = !!S.iconPrev; v.noIcon = !S.iconPrev; v.iconPrev = S.iconPrev || '';
    v.iconReq = T('zorunlu', 'required');
    v.iconAria = S.iconPrev ? T('Uygulama logosunu değiştir', 'Change app icon') : T('Uygulama logosu seç', 'Choose app icon');
    v.iconChg = T('Logoyu değiştir', 'Change icon');
    v.iconBtnSt = S.iconPrev ? 'border:1.5px solid rgba(16,185,129,.55);background:#0A1220;box-shadow:0 8px 20px rgba(10,18,32,.14)' : 'border:1.5px dashed rgba(10,18,32,.35);background:#F7F8F6;color:rgba(10,18,32,.7)';
    v.pickIcon = () => document.getElementById('icon-file').click();
    const yon = S.own || 0, YON = ['sayfa', 'play', 'gorsel'];
    v.own = [[T('Gizlilik sayfasına kod', 'Code on privacy page'), T('Kodu yapıştır, biz okuyalım', 'Paste the code, we read it'), T('Önerilen', 'Recommended')],
             [T('Play Console’a robot ekle', 'Add our robot to Play Console'), T('Salt okunur izin, en sağlam yol', 'Read-only access, the strongest way'), T('Otomatik', 'Automatic')],
             [T('Ekran görüntüsü', 'Screenshot'), T('Kodun göründüğü ekranı yükle', 'Upload a screen showing the code'), T('Yedek', 'Fallback')]].map((t, i) => ({
      n: String(i + 1), title: t[0], sub: t[1], tag: t[2], sel: i === yon ? 'true' : 'false', go: () => this.setState({ own: i, v: S.v === 'ok' ? 'ok' : 'idle' }),
      st: i === yon ? 'background:#ECFDF5;box-shadow:inset 0 0 0 2px #10B981' : 'background:#F7F7F5;box-shadow:inset 0 0 0 1px rgba(10,18,32,.1)',
      dot: i === yon ? 'background:#10B981;color:#04261A' : 'background:#FFFFFF;color:#0A1220;box-shadow:inset 0 0 0 1px rgba(10,18,32,.2)',
      tagSt: i === 2 ? 'background:#F2F4F1;color:rgba(10,18,32,.7)' : 'background:#D1FAE5;color:#065F46' }));
    v.ownA = yon === 0; v.ownB = yon === 1; v.ownC = yon === 2;
    v.robot = 'imece-robot@erkam-web.iam.gserviceaccount.com';
    v.copyRobot = () => { try { navigator.clipboard && navigator.clipboard.writeText(v.robot); } catch (e) {} this.err(T('Adres kopyalandı.', 'Address copied.'), true); };
    v.vWait = S.v === 'wait'; v.vIdle = S.v === 'idle' || !S.v;
    v.verifyL = yon === 0 ? T('Kodu ekledim, kontrol et', 'I added the code, check') : yon === 1 ? T('Ekledim, kontrol et', 'Added, check') : T('Gönder', 'Send');
    v.ownFileL = S.ownName || T('Ekran görüntüsü seç', 'Choose a screenshot');
    v.pickOwn = () => document.getElementById('own-file').click();
    const ask = () => Erkam.sb.functions.invoke('sahiplik_kontrol', { body: { app: S.appId, yontem: YON[yon] } }).then(({ data, error }) => {
      if (!error && data && data.ok) { this.setState({ v: 'ok' }); return; }
      if (data && data.bekliyor) { this.setState({ v: 'wait' }); return; }
      this.setState({ v: 'idle' }); this.err((data && data.hata) || T('Kontrol edilemedi, tekrar dene.', 'Could not check, try again.'));
    });
    v.verify = async () => {
      if (yon === 2) {
        if (!this._own) { this.err(T('Önce ekran görüntüsü seç.', 'Choose a screenshot first.')); return; }
        this.setState({ v: 'busy' });
        try {
          const path = S.user.id + '/sahiplik/' + S.appId + '-' + this._own.sha.slice(0, 12) + '.webp';
          const up = await Erkam.sb.storage.from('kanitlar').upload(path, this._own.blob, { contentType: 'image/webp', upsert: true });
          if (up.error) throw up.error;
          await Erkam.rpc('sahiplik_gorsel_gonder', { p_app: S.appId, p_dosya: path });
        } catch (e) { this.setState({ v: 'idle' }); this.err(Erkam.msg(e)); return; }
        return ask();
      }
      this.setState({ v: 'busy' }); ask();
    };
    const RF = this._refs || [];
    v.refs = RF.map((k, i) => ({ u: k.u, del: () => { RF.splice(i, 1); this.setState({ nRef: RF.length }); } }));
    v.refFull = RF.length >= 4;
    v.pickRef = () => document.getElementById('ref-file').click();
    const refYukle = async (app) => {
      const yol = [];
      for (const k of RF) {
        const path = S.user.id + '/ornek/' + app + '-' + k.sha.slice(0, 12) + '.webp';
        const up = await Erkam.sb.storage.from('vitrin').upload(path, k.blob, { contentType: 'image/webp', upsert: true });
        if (up.error) throw up.error;
        yol.push(path);
      }
      if (yol.length) await Erkam.rpc('ornek_gorsel_ekle', { p_app: app, p_dosyalar: yol });
    };
    v.next = () => {
      if (step === 1) {
        if (!this._icon) { this.err(T('Uygulamanın logosunu (simge) ekle.', 'Add your app icon (logo).')); return; }
        const a = val('f-ad'); if (a.length < 2) { this.err(T('Uygulamanın adını yaz.', 'Enter the app name.')); return; }
        if (RF.length < 2) { this.err(T('Uygulamanın içinden en az 2 ekran görüntüsü ekle. Testçilerin kanıtları bunlarla karşılaştırılır.', 'Add at least 2 screenshots from inside the app. Testers\' proofs are compared with them.')); return; }
        this.setState({ fAd: a, fSoru: val('f-soru'), step: 2 }); return;
      }
      if (step === 2) {
        if (this._subApp) return;
        if (!this._icon) { this.err(T('Uygulamanın logosunu (simge) ekle.', 'Add your app icon (logo).')); this.setState({ step: 1 }); return; }
        const o = val('f-opt'), k = val('f-pkg'), g = val('f-giz');
        if (!/^https:\/\/play\.google\.com\/apps\/testing\//.test(o)) { this.err(T('Katılma bağlantısı https://play.google.com/apps/testing/ ile başlamalı.', 'The opt-in link must start with https://play.google.com/apps/testing/')); return; }
        if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(k)) { this.err(T('Paket adı com.ornek.uygulama gibi olmalı.', 'Package name should look like com.example.app.')); return; }
        if (o.indexOf(k) < 0) { this.err(T('Paket adı bağlantıdakiyle aynı olmalı.', 'The package name must match the link.')); return; }
        if (g && !/^https:\/\//.test(g)) { this.err(T('Gizlilik bağlantısı https:// ile başlamalı.', 'Privacy link must start with https://')); return; }
        this.setState({ fOpt: o, fPkg: k, fGiz: g });
        this._subApp = true;
        (async () => {
          try {
            const ext = this._icon.type === 'image/png' ? 'png' : 'webp';
            const simgePath = S.user.id + '/simge/' + this._icon.sha.slice(0, 16) + '.' + ext;
            const up = await Erkam.sb.storage.from('vitrin').upload(simgePath, this._icon.blob, { contentType: this._icon.type, upsert: true });
            if (up.error) throw up.error;
            const d = await Erkam.rpc('uygulama_ekle', { p_ad: S.fAd, p_package: k, p_opt_in_link: o, p_gizlilik_link: g || null, p_gunluk_soru: S.fSoru || null, p_simge: simgePath });
            const r = d && d[0];
            try { await refYukle(r.app); } catch (e) { this.err(Erkam.msg(e)); }
            this.setState({ kod: r.kod, appId: r.app, step: 3, v: 'idle' });
          } catch (e) { this.err(Erkam.msg(e)); } finally { this._subApp = false; }
        })();
        return;
      }
      if (step === 3) { if (S.v === 'ok' || S.v === 'wait') this.setState({ step: 4 }); return; }
      if (step === 4 && S.rulesOk) { this.setState({ sent: true }); this.load(); }
    };
    if (step === 3) v.nextSt = (S.v === 'ok' || S.v === 'wait') ? '' : 'opacity:.45;cursor:not-allowed';
    v.copy = () => { try { navigator.clipboard && navigator.clipboard.writeText(S.kod || ''); } catch (e) {} this.setState({ copied: true }); };
    v.tx = Object.assign({}, v.tx, {
      k61: T('Play Console › Kapalı test › Testçiler › Google Grupları: erkam-imece@googlegroups.com', 'Play Console › Closed testing › Testers › Google Groups: erkam-imece@googlegroups.com'),
      k82: S.v === 'wait' ? T((S.fAd || '') + ' onay sırasında', (S.fAd || '') + ' is waiting for review') : T((S.fAd || '') + ' vitrinde', (S.fAd || '') + ' is live on Explore'),
      k83: T('Kayıtlar 15’e ulaşınca 14 günlük test herkes için aynı gün başlar ve sana e-posta gelir. Bu arada başkalarını test edebilirsin.', 'When sign-ups reach 15, the 14-day test starts the same day for everyone and you get an email. Meanwhile you can test others.')
    });
    // Testlerim
    const prf = S.prf || [];
    const run = mem.filter((m) => ['kayitli', 'yedek', 'aktif'].includes(m.durum));
    v.nTests = String(mem.filter((m) => m.durum === 'bitirdi').length);
    v.emanet = v.puan < 0 ? -v.puan : 0;
    const mine = run.map((m, k) => {
      const t = m.t || {}, n = (t.app && t.app.ad) || '', d = t.durum === 'suruyor' ? gunu(t.baslangic) : 0;
      const ic = Erkam.simgeUrl(t.app && t.app.simge);
      const ps = prf.filter((x) => x.test === m.test);
      const today = d >= 1 && d <= 14 && ps.some((x) => x.gun === d);
      const cells = Array.from({ length: 14 }, (_, i) => {
        const g = i + 1, pr = ps.find((x) => x.gun === g);
        if (pr) return { n: g, tip: T(g + '. gün kanıt yüklendi', 'Day ' + g + ': proof uploaded'), st: pr.durum === 'red' ? 'background:#FDE68A;color:#713F12' : 'background:#10B981;color:#04261A' };
        if (d && g < d) return { n: g, tip: T(g + '. gün kanıt yok', 'Day ' + g + ': no proof'), st: 'background:#F4C7C0;color:#7F1D1D' };
        if (d && g === d) return { n: g, tip: T('Bugün', 'Today'), st: 'background:#FFFFFF;color:#0A1220;box-shadow:inset 0 0 0 2px #0A1220' };
        return { n: g, tip: T(g + '. gün', 'Day ' + g), st: 'background:#F2F4F1;color:rgba(10,18,32,.45)' };
      });
      const can = m.durum === 'aktif' && d >= 1 && d <= 14 && !today;
      return { n, L: (n[0] || '?').toLocaleUpperCase('tr'), col: COLS[k % COLS.length], ic, img: !!ic, letter: !ic, cells, test: m.test, day: d, q: (t.app && t.app.gunluk_soru) || '',
        sub: d ? T('14 günün ' + Math.min(d, 14) + '. günü', 'Day ' + Math.min(d, 14) + ' of 14') : (m.durum === 'yedek' ? T('Yedektesin · 15 kişi bekleniyor', 'Spare · waiting for 15') : T('15 kişi bekleniyor', 'Waiting for 15 people')),
        emL: T('+' + m.kazanilan + ' kazanıldı', '+' + m.kazanilan + ' earned'), aria: n, upd: false, rej: false, canAppeal: false,
        checked: !can, checkLabel: today ? T('Bugünkü kanıt yüklendi', 'Today’s proof uploaded') : T('Bugünün kanıtını yükle', 'Upload today’s proof'),
        proof: () => { if (can) this.setState({ proof: k, shot: false }); }, fbDone: m.geri_bildirim_tamam, fbAsk: false, fbOpen: false };
    });
    v.mine = mine;
    const pf = mine[Math.max(0, S.proof)] || { n: '', q: '', day: 0 };
    v.pf = pf; v.pfSub = pf.n + T(' · ' + pf.day + '. gün', ' · day ' + pf.day);
    v.shotName = S.shotName || ''; v.shotTime = S.shotTime || '';
    v.pickShot = () => document.getElementById('pf-file').click();
    v.sendProof = async () => {
      if (!S.shot || !this._shot || this._busy) return;
      this._busy = true;
      try {
        const path = S.user.id + '/' + pf.test + '/' + pf.day + '-' + this._shot.sha.slice(0, 12) + '.webp';
        const up = await Erkam.sb.storage.from('kanitlar').upload(path, this._shot.blob, { contentType: 'image/webp', upsert: false });
        if (up.error && !/exists/i.test(up.error.message)) throw up.error;
        await Erkam.rpc('kanit_gonder', { p_test: pf.test, p_dosya: path, p_sha256: this._shot.sha, p_phash: this._shot.phash, p_ekran_saati: this._shotAt.toISOString(), p_cevap: val('pf-cevap') || null });
        this._shot = null; this.setState({ proof: -1, shot: false }); this.err(T('Kanıt gönderildi. Otomatik kontrolden geçtiyse +1 puan hemen eklendi.', 'Proof sent. If it passed the automatic check, +1 point was added right away.'), true); Erkam.refresh(); this.load();
      } catch (e) { this.err(Erkam.msg(e)); } finally { this._busy = false; }
    };
    // Benim uygulamam
    const my = S.my;
    v.hasMyApp = !!(my && my.test); v.never = false;
    v.myIc = ''; v.myImg = false; v.myNoImg = true;
    if (my) {
      v.myAd = my.ad; v.myL = (my.ad[0] || '?').toLocaleUpperCase('tr');
      v.myIc = Erkam.simgeUrl(my.simge); v.myImg = !!v.myIc; v.myNoImg = !v.myIc;
      v.myState = !my.sahiplik_onay ? T('Sahiplik onayı bekleniyor', 'Waiting for ownership check') : (my.test && my.test.durum === 'suruyor' ? T('Test sürüyor', 'Test running') : T('Kayıt toplanıyor', 'Gathering sign-ups'));
      const ok = my.test && my.test.durum === 'suruyor' ? 15 : (my.kisi || 0);
      v.ok = ok;
      v.seatBar = Array.from({ length: 15 }, (_, i) => ({ st: i < ok ? 'background:#10B981' : (i >= 12 ? 'background:rgba(242,244,241,.12);box-shadow:inset 0 0 0 1px rgba(242,244,241,.25)' : 'background:rgba(242,244,241,.12)') }));
      v.seatNote = ok >= 15 ? '' : T((15 - ok) + ' kayıt daha gerekiyor. 15 olunca 14 gün herkes için aynı gün başlar ve testçilere e-posta gider.', (15 - ok) + ' more sign-ups needed. At 15, the 14 days start the same day for everyone and testers get an email.');
    }
    v.testers = [];
    return v;
  }
  setState(p) {
    if (p && p.lang) { try { localStorage.setItem('erkam-lang', p.lang); } catch (e) {} document.documentElement.lang = p.lang; }
    return super.setState(p);
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
"""
    assert '{{tx.k100}}</h2>' in body
    body = body.replace('{{tx.k100}}</h2>', '{{tx.k100}}</h2><a href="gelistirici.html" style="align-self:flex-start;display:inline-flex;align-items:center;min-height:40px;padding:0 16px;border-radius:999px;background:#10B981;color:#04261A;font-family:\'Bricolage Grotesque\',sans-serif;font-weight:600;font-size:14px;text-decoration:none">Geliştirici paneli →</a>', 1)
    page('imece.html', 'Erkam İmece — Android kapalı test topluluğu',
         'Google Play kapalı testi için 15 testçiyi imeceyle bul. Başkasının uygulamasını test et, puan kazan; kendi uygulamanı 14 günlük teste çıkar.',
         helmet, body, script, extra, pre=AUTH)


def build_admin():
    helmet, body, script = split(SRC / 'ImeceSahiplik.dc.html')
    # Yalnız sağdaki yönetici kuyruğu
    i = body.index('<section aria-labelledby="s3-title"'); j = body.index('<section aria-labelledby="q-title"')
    body = body[:i] + body[j:]
    body = body.replace('grid-template-columns: repeat(auto-fit, minmax(min(100%, 560px), 1fr))', 'grid-template-columns: minmax(0, 760px); justify-content: center')
    body = body.replace('Yönetim paneli · yeni bölüm', '<a href="index.html">Erkam</a> · Yönetim')
    body = body.replace('<div style="width: 120px; aspect-ratio: 9 / 16; border-radius: 12px; background: rgba(242,244,241,.12); display: flex; align-items: center; justify-content: center; font-size: 13px; color: rgba(242,244,241,.6)">Ekran görüntüsü</div>',
        '<a href="{{q.img}}" target="_blank" rel="noopener" style="display: block; width: 120px; aspect-ratio: 9 / 16; border-radius: 12px; overflow: hidden; background: rgba(242,244,241,.12)"><img src="{{q.img}}" alt="{{q.alt}}" style="width: 100%; height: 100%; object-fit: cover"></a>')
    body = body.replace('<button type="button" class="btn" style="min-height: 44px; padding: 0 20px; border-radius: 999px; border: 0; background: #10B981;', '<button type="button" class="btn" onClick="{{q.ok}}" style="min-height: 44px; padding: 0 20px; border-radius: 999px; border: 0; background: #10B981;')
    body = body.replace('<button type="button" class="btn" style="min-height: 44px; padding: 0 20px; border-radius: 999px; border: 1px solid rgba(248,113,113,.6);', '<button type="button" class="btn" onClick="{{q.no}}" style="min-height: 44px; padding: 0 20px; border-radius: 999px; border: 1px solid rgba(248,113,113,.6);')
    body = body.replace(' Listede bekleyen olunca sana e-posta gelir.', '')
    # Kayıt sınırı kartı (ImeceSira tasarımının sağ bölümü)
    _h, sb, _s = split(SRC / 'ImeceSira.dc.html')
    a = sb.index('<section aria-labelledby="l-title"'); b = sb.index('</section>', a) + len('</section>')
    limit = sb[a:b].replace('Yönetim paneli · yeni bölüm', 'Deneme turu').replace(' ve e-posta alır.', '.')
    q = body.index('<section aria-labelledby="q-title"')
    body = body[:q] + limit + body[q:]
    sup = ('<section aria-labelledby="s-title" style="display: flex; flex-direction: column; gap: 20px">'
      '<p style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 15px; font-weight: 600; color: #047857">Hile kontrolü</p>'
      '<div style="padding: 32px; border-radius: 24px; background: #FFFFFF; box-shadow: 0 1px 0 rgba(10,18,32,.08); display: flex; flex-direction: column; gap: 16px">'
      '<div style="display: flex; align-items: baseline; justify-content: space-between; gap: 12px"><h2 id="s-title" style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 28px; font-weight: 650">Şüpheliler</h2>'
      '<span style="font-size: 15px; color: rgba(10,18,32,.6)">Kimse engellenmez, yalnız sana bildirilir</span></div>'
      '<sc-for list="{{sup}}" as="x" hint-placeholder-count="2"><article style="display: flex; flex-direction: column; gap: 8px; padding: 16px 18px; border-radius: 16px; background: #F7F7F5">'
      '<div style="display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap"><span style="padding: 4px 10px; border-radius: 999px; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 13px; font-weight: 600; {{x.tagSt}}">{{x.tag}}</span><span style="font-size: 14px; color: rgba(10,18,32,.6)">{{x.when}}</span></div>'
      '<span style="font-size: 16px; line-height: 1.5">{{x.kim}}</span><span style="font-size: 15px; color: rgba(10,18,32,.65)">{{x.not}}</span>'
      '<sc-if value="{{x.kanit}}" hint-placeholder-val="{{ false }}"><div style="display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap">'
      '<sc-if value="{{x.img}}" hint-placeholder-val="{{ false }}"><a href="{{x.img}}" target="_blank" rel="noopener" style="display: block; width: 96px; aspect-ratio: 9 / 16; border-radius: 10px; overflow: hidden; background: #E5E7EB"><img src="{{x.img}}" alt="Şüpheli kanıt" style="width: 100%; height: 100%; object-fit: cover"></a></sc-if>'
      '<span style="display: flex; gap: 8px; flex-wrap: wrap"><button type="button" class="btn" onClick="{{x.onay}}" style="min-height: 40px; padding: 0 16px; border-radius: 999px; border: 0; background: #10B981; color: #04261A; font: 600 14px \'Bricolage Grotesque\', sans-serif">Kanıtı onayla</button>'
      '<button type="button" class="btn" onClick="{{x.red}}" style="min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid #F87171; background: #FFFFFF; color: #991B1B; font: 600 14px \'Bricolage Grotesque\', sans-serif">Reddet</button></span></div></sc-if>'
      '<button type="button" class="btn" onClick="{{x.ok}}" style="align-self: flex-start; min-height: 40px; padding: 0 16px; border-radius: 999px; border: 0; background: #0A1220; color: #F2F4F1; font: 600 14px \'Bricolage Grotesque\', sans-serif">Baktım</button></article></sc-for>'
      '<sc-if value="{{supYok}}" hint-placeholder-val="{{ false }}"><p style="margin: 0; font-size: 16px">Şüpheli bir şey yok.</p></sc-if>'
      '</div></section>')
    err = ('<section aria-labelledby="h-title" style="display: flex; flex-direction: column; gap: 20px">'
      '<p style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 15px; font-weight: 600; color: #047857">Site sağlığı</p>'
      '<div style="padding: 32px; border-radius: 24px; background: #FFFFFF; box-shadow: 0 1px 0 rgba(10,18,32,.08); display: flex; flex-direction: column; gap: 14px">'
      '<div style="display: flex; align-items: baseline; justify-content: space-between; gap: 12px"><h2 id="h-title" style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 28px; font-weight: 650">Site hataları</h2>'
      '<button type="button" class="btn" onClick="{{hTemizle}}" style="min-height: 40px; padding: 0 16px; border-radius: 999px; border: 0; background: #F2F4F1; color: #0A1220; font: 600 14px \'Bricolage Grotesque\', sans-serif">Temizle</button></div>'
      '<sc-for list="{{hatalar}}" as="h" hint-placeholder-count="2"><div style="padding: 12px 14px; border-radius: 12px; background: #FEF2F2; display: flex; flex-direction: column; gap: 4px">'
      '<span style="font-family: ui-monospace, Menlo, monospace; font-size: 14px; color: #7F1D1D; word-break: break-word">{{h.mesaj}}</span>'
      '<span style="font-size: 13px; color: rgba(10,18,32,.6)">{{h.alt}}</span></div></sc-for>'
      '<sc-if value="{{hYok}}" hint-placeholder-val="{{ false }}"><p style="margin: 0; font-size: 16px">Hata yok, her şey yolunda.</p></sc-if>'
      '</div></section>')
    itz = ('<section aria-labelledby="i-title" style="display: flex; flex-direction: column; gap: 20px">'
      '<p style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 15px; font-weight: 600; color: #047857">İtirazlar</p>'
      '<div style="padding: 32px; border-radius: 24px; background: #FFFFFF; box-shadow: 0 1px 0 rgba(10,18,32,.08); display: flex; flex-direction: column; gap: 14px">'
      '<h2 id="i-title" style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 28px; font-weight: 650">Karar bekleyen itirazlar</h2>'
      '<span style="font-size: 15px; color: rgba(10,18,32,.6)">48 saatte kıdemli oyu tamamlanmayanlar ve kıdemli olmayan dönemde gelenler. Oylanırken de karar verebilirsin.</span>'
      '<sc-for list="{{itz}}" as="x" hint-placeholder-count="1"><article style="display: flex; gap: 14px; padding: 14px; border-radius: 16px; background: #F7F7F5; align-items: flex-start; flex-wrap: wrap">'
      '<a href="{{x.img}}" target="_blank" rel="noopener" style="width: 64px; aspect-ratio: 9 / 16; border-radius: 10px; overflow: hidden; background: #0A1220; display: block"><sc-if value="{{x.img}}" hint-placeholder-val="{{ false }}"><img src="{{x.img}}" alt="Kanıt" style="width: 100%; height: 100%; object-fit: cover"></sc-if></a>'
      '<span style="flex: 1; min-width: 200px; display: flex; flex-direction: column; gap: 4px"><b style="font-family: \'Bricolage Grotesque\', sans-serif">{{x.baslik}}</b><span style="font-size: 14px; color: rgba(10,18,32,.65)">Ret: {{x.ret}}</span><span style="font-size: 15px">“{{x.not}}”</span><span style="font-size: 13px; color: #B45309">{{x.durum}}</span></span>'
      '<span style="display: flex; flex-direction: column; gap: 6px"><button type="button" class="btn" onClick="{{x.hakli}}" style="min-height: 38px; padding: 0 14px; border-radius: 999px; border: 0; background: #10B981; color: #04261A; font: 600 13px \'Bricolage Grotesque\', sans-serif">Testçi haklı</button>'
      '<button type="button" class="btn" onClick="{{x.haksiz}}" style="min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid #F87171; background: #fff; color: #991B1B; font: 600 13px \'Bricolage Grotesque\', sans-serif">Ret doğru</button></span></article></sc-for>'
      '<sc-if value="{{itzYok}}" hint-placeholder-val="{{ false }}"><p style="margin: 0; font-size: 16px">Bekleyen itiraz yok.</p></sc-if></div></section>')
    q2 = body.index('<section aria-labelledby="q-title"')
    body = body[:q2] + sup + itz + err + body[q2:]
    k = body.index('<p style="margin: 0; font-size: 15px; line-height: 1.5; color: rgba(242,244,241,.7)">Gizlilik')
    body = body[:k] + '<sc-if value="{{empty}}" hint-placeholder-val="{{ false }}"><p style="margin: 0; font-size: 17px">{{emptyMsg}}</p></sc-if>' + body[k:]
    gate = ('<sc-if value="{{kapali}}" hint-placeholder-val="{{ false }}"><div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; background: #F2F4F1">'
      '<div style="width: 100%; max-width: 420px; padding: 32px; border-radius: 24px; background: #FFFFFF; box-shadow: 0 1px 0 rgba(10,18,32,.08); display: flex; flex-direction: column; gap: 16px">'
      '<p style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 15px; font-weight: 600; color: #047857"><a href="index.html" style="color: inherit">Erkam</a> · Yönetim</p>'
      '<h1 style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 28px; font-weight: 650">{{kBaslik}}</h1>'
      '<p style="margin: 0; font-size: 16px; line-height: 1.5; color: rgba(10,18,32,.7)">{{kMetin}}</p>'
      '<sc-if value="{{kForm}}" hint-placeholder-val="{{ false }}"><label style="display: flex; flex-direction: column; gap: 6px"><span style="font-size: 15px; font-weight: 600">Yönetici şifresi</span>'
      '<input id="y-sifre" class="fld" type="password" autocomplete="{{kAuto}}" minlength="10" required style="min-height: 48px; padding: 0 14px; border-radius: 12px; border: 1px solid rgba(10,18,32,.2); font-size: 16px"></label>'
      '<sc-if value="{{kYeni}}" hint-placeholder-val="{{ false }}"><label style="display: flex; flex-direction: column; gap: 6px"><span style="font-size: 15px; font-weight: 600">Şifre tekrar</span>'
      '<input id="y-sifre2" class="fld" type="password" autocomplete="new-password" minlength="10" required style="min-height: 48px; padding: 0 14px; border-radius: 12px; border: 1px solid rgba(10,18,32,.2); font-size: 16px"></label></sc-if>'
      '<button type="button" class="btn" onClick="{{gonder}}" disabled="{{kMesgul}}" style="min-height: 48px; border-radius: 999px; border: 0; background: #0A1220; color: #F2F4F1; font: 600 16px \'Bricolage Grotesque\', sans-serif; cursor: pointer">{{kDugme}}</button></sc-if>'
      '<sc-if value="{{kHata}}" hint-placeholder-val="{{ false }}"><p role="alert" style="margin: 0; padding: 10px 14px; border-radius: 12px; background: #FEF2F2; color: #991B1B; font-size: 15px">{{kHata}}</p></sc-if>'
      '<sc-if value="{{kHesap}}" hint-placeholder-val="{{ false }}"><a href="giris.html" style="font-size: 15px; color: #047857">Erkam Sosyal hesabıyla giriş yap</a></sc-if>'
      '</div></div></sc-if>')
    cih = ('<section aria-labelledby="c-title" style="display: flex; flex-direction: column; gap: 20px">'
      '<p style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 15px; font-weight: 600; color: #047857">Güvenlik</p>'
      '<div style="padding: 32px; border-radius: 24px; background: #FFFFFF; box-shadow: 0 1px 0 rgba(10,18,32,.08); display: flex; flex-direction: column; gap: 12px">'
      '<h2 id="c-title" style="margin: 0; font-family: \'Bricolage Grotesque\', sans-serif; font-size: 28px; font-weight: 650">Güvenli cihazlarım</h2>'
      '<p style="margin: 0; font-size: 15px; color: rgba(10,18,32,.65)">Bu cihazlarda panel şifre sormaz. Kullanmadığını kaldır; o cihazda bir dahaki girişte şifre sorulur.</p>'
      '<sc-for list="{{cihazlar}}" as="c" hint-placeholder-count="2"><div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; background: #F7F7F5">'
      '<span style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 16px; font-weight: 600">{{c.ad}}</span><span style="font-size: 13px; color: rgba(10,18,32,.6)">{{c.alt}}</span></span>'
      '<button type="button" class="btn" onClick="{{c.sil}}" style="min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid #F87171; background: #FFFFFF; color: #991B1B; font: 600 13px \'Bricolage Grotesque\', sans-serif">Kaldır</button></div></sc-for>'
      '</div></section>')
    q3 = body.index('<section aria-labelledby="q-title"')
    body = gate + '<sc-if value="{{acik}}" hint-placeholder-val="{{ true }}">' + body[:q3] + cih + body[q3:] + '</sc-if>'
    extra = r"""
const CIHAZ_KEY = 'erkam-yonetici';
function cihazAdi() {
  const u = navigator.userAgent;
  const os = /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Cihaz';
  const br = /Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'Tarayıcı';
  return br + ' · ' + os;
}
class Page extends Component {
  componentDidMount() {
    this.setState({ kapi: 'bekle' });
    Erkam.onChange(async (a) => {
      if (!a.user) { this.setState({ kapi: 'hesap' }); return; }
      let d;
      try { d = await Erkam.rpc('yonetici_durum'); } catch (e) { this.setState({ kapi: 'hesap', kHata: Erkam.msg(e) }); return; }
      if (!d.yonetici) { this.setState({ kapi: 'hesap' }); return; }
      if (!d.oturum) {
        let t = null; try { t = localStorage.getItem(CIHAZ_KEY); } catch (e) {}
        let ok = false; if (t) { try { ok = await Erkam.rpc('yonetici_cihaz', { p_anahtar: t }); } catch (e) {} }
        if (!ok) { this.setState({ kapi: d.sifre_var ? 'giris' : 'olustur' }); return; }
      }
      this.ac();
    });
  }
  ac() { this.setState({ kapi: 'acik' }); this.load(); this.ozet(); this.sup(); this.cihaz(); }
  async cihaz() { try { this.setState({ cl: await Erkam.rpc('yonetici_cihaz_listesi') }); } catch (e) {} }
  async kapiGonder(ev) {
    if (ev) ev.preventDefault();
    const s1 = (document.getElementById('y-sifre') || {}).value || '';
    const yeni = this.state.kapi === 'olustur';
    if (s1.length < 10) { this.setState({ kHata: 'Şifre en az 10 karakter olmalı.' }); return; }
    if (yeni && s1 !== ((document.getElementById('y-sifre2') || {}).value || '')) { this.setState({ kHata: 'İki şifre aynı değil.' }); return; }
    this.setState({ kMesgul: true, kHata: '' });
    try {
      const t = await Erkam.rpc(yeni ? 'yonetici_sifre_olustur' : 'yonetici_giris', { p_sifre: s1, p_ad: cihazAdi() });
      try { localStorage.setItem(CIHAZ_KEY, t); } catch (e) {}
      this.setState({ kMesgul: false }); this.ac();
    } catch (e) { this.setState({ kMesgul: false, kHata: Erkam.msg(e) }); }
  }""" + r"""
  async sup() {
    try {
      const sl = await Erkam.rpc('supheli_listesi');
      const paths = sl.map((x) => x.dosya).filter(Boolean); const urls = {};
      if (paths.length) { const r = await Erkam.sb.storage.from('kanitlar').createSignedUrls(paths, 3600); (r.data || []).forEach((u) => { urls[u.path] = u.signedUrl; }); }
      this.setState({ sl: sl.map((x) => Object.assign({}, x, { url: urls[x.dosya] || '' })) });
    } catch (e) {}
    try { this.setState({ hl: await Erkam.rpc('hata_listesi') }); } catch (e) {}
    try {
      const il = await Erkam.rpc('itiraz_yonetici_listesi'); const ip = il.map((x) => x.dosya).filter(Boolean), iu = {};
      if (ip.length) { const r = await Erkam.sb.storage.from('kanitlar').createSignedUrls(ip, 3600); (r.data || []).forEach((u) => { iu[u.path] = u.signedUrl; }); }
      this.setState({ il: il.map((x) => Object.assign({}, x, { url: iu[x.dosya] || '' })) });
    } catch (e) {}
  }
  async ozet() { try { const d = (await Erkam.rpc('kayit_ozet'))[0]; this.setState({ oz: d }); } catch (e) {} }
  limit(n) { Erkam.rpc('kayit_limiti_ayarla', { p_limit: n }).then((r) => this.setState({ oz: r[0] })).catch((e) => this.setState({ msg: Erkam.msg(e) })); }
  async load() {
    let rows = [];
    try { rows = await Erkam.rpc('sahiplik_kuyrugu'); } catch (e) { this.setState({ msg: Erkam.msg(e), items: [] }); return; }
    const paths = rows.map((r) => r.gorsel).filter(Boolean);
    const urls = {};
    if (paths.length) { const s = await Erkam.sb.storage.from('kanitlar').createSignedUrls(paths, 3600); (s.data || []).forEach((x) => { urls[x.path] = x.signedUrl; }); }
    this.setState({ items: rows.map((r) => Object.assign({}, r, { url: urls[r.gorsel] || '' })), msg: '' });
  }
  karar(app, onay) { Erkam.rpc('sahiplik_karar', { p_app: app, p_onay: onay }).then(() => this.load()).catch((e) => this.setState({ msg: Erkam.msg(e) })); }
  renderVals() {
    const v = super.renderVals();
    const K = this.state.kapi || 'bekle';
    v.acik = K === 'acik'; v.kapali = !v.acik;
    v.kForm = K === 'olustur' || K === 'giris'; v.kYeni = K === 'olustur'; v.kHesap = K === 'hesap';
    v.kAuto = K === 'olustur' ? 'new-password' : 'current-password';
    v.kBaslik = { bekle: 'Kontrol ediliyor…', hesap: 'Bu sayfa yalnız yönetici için', olustur: 'Yönetici şifresi oluştur', giris: 'Yeni cihaz' }[K] || '';
    v.kMetin = { bekle: '', hesap: 'Erkam Sosyal hesabıyla giriş yapmalısın.', olustur: 'İlk kez giriyorsun. En az 10 karakterlik bir şifre belirle. Bu cihaz güvenli cihaz olarak kaydedilir, burada bir daha şifre sorulmaz.', giris: 'Bu tarayıcıyı tanımıyoruz. Şifreni bir kez gir; bu cihaz güvenli olarak kaydedilir.' }[K] || '';
    v.kDugme = this.state.kMesgul ? 'Bekle…' : (K === 'olustur' ? 'Şifreyi oluştur' : 'Gir');
    v.kMesgul = !!this.state.kMesgul; v.kHata = this.state.kHata || '';
    v.gonder = (e) => this.kapiGonder(e);
    v.cihazlar = (this.state.cl || []).map((c) => ({ ad: c.ad + (c.bu ? ' (bu cihaz)' : ''),
      alt: 'Son giriş: ' + new Date(c.son).toLocaleString('tr-TR') + ' · Eklendi: ' + new Date(c.created_at).toLocaleDateString('tr-TR'),
      sil: () => Erkam.rpc('yonetici_cihaz_sil', { p_id: c.id }).then(() => { if (c.bu) { try { localStorage.removeItem(CIHAZ_KEY); } catch (e) {} location.reload(); } else this.cihaz(); }) }));
    const it = this.state.items || [];
    const once = (t) => { const m = Math.round((Date.now() - new Date(t)) / 60000); return m < 60 ? m + ' dakika önce' : Math.round(m / 60) + ' saat önce'; };
    v.queue = it.map((r) => {
      const o = r.okunan;
      return { n: r.ad, pkg: r.package_name, img: r.url, alt: r.ad + ' sahiplik ekran görüntüsü',
        code: o ? (o.kod ? 'Kod okundu: ' + r.sahiplik_kodu : 'Kod okunamadı (' + r.sahiplik_kodu + ')') : 'Otomatik okuma yapılmadı (' + r.sahiplik_kodu + ')',
        codeDot: o && o.kod ? 'background:#10B981' : (o ? 'background:#F87171' : 'background:#F59E0B'),
        pkgRead: o ? (o.paket ? 'Paket adı okundu' : 'Paket adı okunamadı') : 'Paket adını görüntüde kontrol et',
        pkgDot: o && o.paket ? 'background:#10B981' : (o ? 'background:#F87171' : 'background:#F59E0B'),
        when: 'Yükleme: ' + once(r.tarih), ok: () => this.karar(r.app, true), no: () => this.karar(r.app, false) };
    });
    v.empty = !it.length; v.emptyMsg = this.state.msg || 'Bekleyen yok.';
    const TUR = { ayni_cihaz: ['Aynı cihaz', 'background:#FEE2E2;color:#7F1D1D', 'İki hesap aynı tarayıcıdan girdi. Aile ya da ortak bilgisayar olabilir; aynı teste birlikte girdiyse dikkat.'],
      ayni_ag: ['Aynı ağ', 'background:#FEF3C7;color:#713F12', 'Aynı teste aynı internet ağından girdiler. Mobil operatörlerde ve yurtlarda normaldir; tek başına hile değildir.'],
      ai_supheli: ['Yapay zekâ şüphelendi', 'background:#FEF3C7;color:#78350F', 'Gemini kanıt görselinde düzenleme izi, yanlış tarih ya da telefon ekranı olmayan bir görüntü gördü. Görsele bak, onayla ya da reddet.'],
      ayni_kanit: ['Aynı kanıt', 'background:#FEE2E2;color:#7F1D1D', 'İki hesap aynı ya da neredeyse aynı ekran görüntüsünü yükledi. Kanıt otomatik onaylanmadı.'] };
    const sl = this.state.sl || [];
    v.sup = sl.map((x) => { const t = TUR[x.tur] || [x.tur, '', '']; return { tag: t[0], tagSt: t[1], not: t[2],
      kim: (x.uye_ad || '?') + ' (' + (x.uye_eposta || '') + ') ↔ ' + (x.diger_ad || '?') + ' (' + (x.diger_eposta || '') + ')' + (x.uygulama ? ' · ' + x.uygulama : ''),
      when: new Date(x.tarih).toLocaleString('tr-TR'), ok: () => Erkam.rpc('supheli_bakildi', { p_id: x.id }).then(() => this.sup()),
      kanit: !!x.proof && x.kanit_durum === 'bekliyor', img: x.url,
      onay: () => Erkam.rpc('kanit_karar', { p_proof: x.proof, p_onay: true }).then(() => Erkam.rpc('supheli_bakildi', { p_id: x.id })).then(() => this.sup()),
      red: () => Erkam.rpc('kanit_karar', { p_proof: x.proof, p_onay: false }).then(() => Erkam.rpc('supheli_bakildi', { p_id: x.id })).then(() => this.sup()) }; });
    const hl = this.state.hl || [];
    v.hatalar = hl.map((h) => ({ mesaj: h.mesaj, alt: (h.sayfa || '') + ' · ' + new Date(h.created_at).toLocaleString('tr-TR') + (h.tarayici ? ' · ' + h.tarayici.slice(0, 60) : '') }));
    v.hYok = !hl.length; v.hTemizle = () => Erkam.rpc('hata_temizle').then(() => this.sup());
    v.supYok = !sl.length;
    const il = this.state.il || [];
    v.itz = il.map((x) => ({ img: x.url, baslik: x.uygulama + ' · ' + x.gun + '. gün', ret: x.ret || '—', not: x.aciklama,
      durum: x.durum === 'yonetici' ? 'Süre doldu: ' + x.oy + ' oy (' + x.hakli + ' haklı)' : 'Oylanıyor: ' + x.oy + '/3',
      hakli: () => Erkam.rpc('itiraz_karar', { p_itiraz: x.id, p_hakli: true }).then(() => this.sup()),
      haksiz: () => Erkam.rpc('itiraz_karar', { p_itiraz: x.id, p_hakli: false }).then(() => this.sup()) }));
    v.itzYok = !il.length;
    const oz = this.state.oz || { n_uye: 0, n_bekleyen: 0, n_limit: 20 }, L = oz.n_limit;
    v.uye = String(oz.n_uye); v.limit = L === 0 ? 'sınırsız' : String(L); v.bekleyen = String(oz.n_bekleyen);
    v.pct = L === 0 ? '100%' : Math.min(100, Math.round(oz.n_uye / L * 100)) + '%';
    v.opts = [20, 100, 1500, 0].map((n) => ({ l: n === 0 ? 'Sınırsız' : String(n), on: n === L ? 'true' : 'false', go: () => this.limit(n),
      st: n === L ? 'background:#0A1220;color:#F2F4F1' : 'background:#F2F4F1;color:#0A1220;box-shadow:inset 0 0 0 1px rgba(10,18,32,.15)' }));
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
"""
    helmet = '<meta name="robots" content="noindex, nofollow">\n' + helmet
    page(ADMIN, 'Yönetim — Erkam', 'Erkam İmece yönetim.', helmet, body, script, extra, pre=AUTH)


def build_dev():
    helmet, body, script = split(SRC / 'GelistiriciPanel.dc.html')
    rep = [
        ('Hesap Defteri · 9. gün', '{{baslik}}'),
        ('<div style="font:700 30px \'Bricolage Grotesque\',sans-serif;color:#F0D080">-187</div>', '<div style="font:700 30px \'Bricolage Grotesque\',sans-serif;color:#F0D080">{{puan}}</div>'),
        ('Borcun her onaylı günle kapanıyor', '{{puanAlt}}'),
        ('font-weight="700" fill="#0A1220">%64</text>', 'font-weight="700" fill="#0A1220">{{yuzde}}</text>'),
        ('aria-label="Google başvurusuna hazırlık yüzde 64"', 'aria-label="Google başvurusuna hazırlık {{yuzde}}"'),
        ('<span style="width:54px;aspect-ratio:9/16;flex:none;border-radius:8px;background:linear-gradient(170deg,#1E3A5F,#0A1220)"></span>',
         '<a href="{{k.img}}" target="_blank" rel="noopener" style="width:54px;aspect-ratio:9/16;flex:none;border-radius:8px;overflow:hidden;background:linear-gradient(170deg,#1E3A5F,#0A1220);display:block"><sc-if value="{{k.img}}" hint-placeholder-val="{{ false }}"><img src="{{k.img}}" alt="Kanıt ekran görüntüsü" style="width:100%;height:100%;object-fit:cover;display:block"></sc-if></a>'),
        ('<button type="button" class="btn" style="min-height:36px;padding:0 14px;border-radius:999px;border:0;background:#10B981;', '<button type="button" class="btn" onClick="{{k.onay}}" style="min-height:36px;padding:0 14px;border-radius:999px;border:0;background:#10B981;'),
        ('<button type="button" class="btn" style="min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #F87171;', '<button type="button" class="btn" onClick="{{k.red}}" style="min-height:36px;padding:0 14px;border-radius:999px;border:1px solid #F87171;'),
        ('<div><p style="margin:0;font:600 14px \'Bricolage Grotesque\',sans-serif;color:#047857">Geliştirici paneli</p>\n      <h1 style="margin:2px 0 0;font:700 34px \'Bricolage Grotesque\',sans-serif;letter-spacing:-.02em">{{baslik}}</h1></div>',
         '<div style="display:flex;align-items:center;gap:14px;min-width:0"><sc-if value="{{appImg}}" hint-placeholder-val="{{ false }}"><img src="{{appIc}}" alt="" width="52" height="52" style="flex:none;width:52px;height:52px;border-radius:23%;object-fit:cover;display:block;box-shadow:0 6px 18px rgba(10,18,32,.14)"></sc-if><sc-if value="{{appNoImg}}" hint-placeholder-val="{{ false }}"><span aria-hidden="true" style="flex:none;width:52px;height:52px;border-radius:23%;background:#0A1220;color:#F2F4F1;display:flex;align-items:center;justify-content:center;font:700 24px \'Bricolage Grotesque\',sans-serif">{{appL}}</span></sc-if><div style="min-width:0"><p style="margin:0;font:600 14px \'Bricolage Grotesque\',sans-serif;color:#047857"><a href="index.html" style="color:inherit">Erkam</a> · <a href="imece.html" style="color:inherit">İmece</a> · Geliştirici paneli</p>\n      <h1 style="margin:2px 0 0;font:700 clamp(22px,3vw,34px) \'Bricolage Grotesque\',sans-serif;letter-spacing:-.02em;overflow-wrap:anywhere">{{baslik}}</h1></div></div>'),
        ('<button type="button" class="btn" onClick="{{s.git}}" style="min-height:40px;padding:0 16px;border-radius:999px;border:0;font:600 14px \'Bricolage Grotesque\',sans-serif;{{s.st}}">{{s.l}}</button>',
         '<button type="button" class="btn" onClick="{{s.git}}" style="display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 14px;border-radius:999px;border:0;font:600 14px \'Bricolage Grotesque\',sans-serif;{{s.st}}"><sc-if value="{{s.img}}" hint-placeholder-val="{{ false }}"><img src="{{s.ic}}" alt="" width="20" height="20" style="width:20px;height:20px;border-radius:23%;object-fit:cover;display:block"></sc-if>{{s.l}}</button>'),
    ]
    for a, b in rep:
        assert a in body, a[:60]
        body = body.replace(a, b, 1)
    DT = [('Günlük kanıt', 'Daily proofs'), ('12 asıl testçi · Google sınırı kesikli çizgi', '12 main testers · Google’s minimum as dashed line'), ('Google’a başvuruya hazır mısın?', 'Ready to apply to Google?'), ('Testçi × gün', 'Tester × day'), ('Onayını bekleyen kanıtlar', 'Proofs awaiting your review'), ('24 saat içinde bakmazsan kendiliğinden onaylanır', 'Auto-approved if you don’t review within 24 hours'), ('Onayla', 'Approve'), ('Reddet', 'Reject'), ('İmece puanın', 'Your İmece points'), ('hazır', 'ready'), ('onaylı', 'approved'), ('bekliyor', 'pending'), ('eksik', 'missing'), ('Bekleyen kanıt yok. Temiz kanıtları yapay zekâ kendisi onaylıyor.', 'No pending proofs. AI approves clean proofs on its own.'), ('· Geliştirici paneli', '· Developer panel')]
    for n, (tr, en) in enumerate(DT):
        for k in ('>' + tr + '<', '> ' + tr + '<'):
            if k in body: body = body.replace(k, k.replace(tr, '{{dt.d%d}}' % n)); break
    # TR/EN dil düğmesi (masaüstünde sağ üstte, mobilde sol menünün altında orantılı)
    dil_hap = (
        '<div role="group" aria-label="{{dilAria}}" style="display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:rgba(10,18,32,.06);box-shadow:inset 0 0 0 1px rgba(10,18,32,.12)">'
        '<button type="button" aria-pressed="{{trOn}}" onClick="{{setTr}}" style="height:28px;min-width:38px;padding:0 9px;border:0;border-radius:999px;font:700 12px \'Bricolage Grotesque\',sans-serif;cursor:pointer;{{trSt}}">TR</button>'
        '<button type="button" aria-pressed="{{enOn}}" onClick="{{setEn}}" style="height:28px;min-width:38px;padding:0 9px;border:0;border-radius:999px;font:700 12px \'Bricolage Grotesque\',sans-serif;cursor:pointer;{{enSt}}">EN</button>'
        '</div>'
    )
    dil_bar = '<div class="dil-desk" style="max-width:1380px;margin:0 auto 12px;display:flex;justify-content:flex-end">' + dil_hap + '</div>'
    dil_mob = '<div class="dil-mob" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid rgba(10,18,32,.07);justify-content:center">' + dil_hap + '</div>'
    # Telefon (B tasarımı): tek cam kart içinde solda orantılı dikey menü, sağda içerik yan yana
    body = body.replace('<div style="box-sizing:border-box;min-height:1180px;padding:28px;', '<div class="dev-wrap" style="box-sizing:border-box;min-height:100vh;padding:20px 28px 28px;', 1)
    body = body.replace('<div style="max-width:1380px;margin:0 auto;display:grid;grid-template-columns:auto minmax(0,1fr);gap:22px">', dil_bar + '<div class="duzen" style="max-width:1380px;margin:0 auto;display:grid;grid-template-columns:auto minmax(0,1fr);gap:22px">', 1)
    body = body.replace('<aside class="kart" style=', '<aside class="kart yan" style=', 1)
    body = body.replace('<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 6px 14px">', '<div class="yan-bas" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 6px 14px">', 1)
    body = body.replace('<sc-for list="{{menu}}"', '<div class="yan-menu"><sc-for list="{{menu}}"', 1)
    body = body.replace('</sc-for>\n  <sc-if value="{{acik}}"', '</sc-for></div>' + dil_mob + '\n  <sc-if value="{{acik}}"', 1)
    helmet = helmet.replace('</style>', '.yan-menu{display:flex;flex-direction:column;gap:6px}\n@media (max-width:820px){.dev-wrap{padding:12px!important;min-height:100vh}.dil-desk{display:none!important}.dil-mob{display:flex!important;margin-top:auto!important;padding-top:12px!important}.duzen{grid-template-columns:132px minmax(0,1fr)!important;gap:0!important;min-height:calc(100vh - 24px);background:rgba(255,255,255,.84);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-radius:22px;box-shadow:0 1px 0 rgba(10,18,32,.05),0 18px 40px -24px rgba(10,18,32,.25);overflow:hidden;align-items:stretch}.yan{position:static!important;width:auto!important;align-self:stretch!important;flex-direction:column!important;padding:14px 8px!important;gap:6px!important;background:rgba(10,18,32,.028)!important;box-shadow:none!important;border-radius:0!important;backdrop-filter:none!important;border-right:1px solid rgba(10,18,32,.07)}.yan-bas{padding:2px 4px 10px!important;border-bottom:1px solid rgba(10,18,32,.07);margin-bottom:4px}.yan-bas>span{font-size:16px!important;gap:7px!important}.yan-bas img{width:26px!important;height:26px!important;border-radius:8px!important}.yan-bas>button{display:none!important}.yan>div:last-child{display:none}.yan-menu{gap:3px!important}.yan-menu>button{width:100%!important;min-height:38px!important;padding:0 8px!important;gap:7px!important;font-size:13px!important;border-radius:10px!important;white-space:nowrap}.yan-menu>button>span:first-child{width:16px!important;font-size:14px!important}.bos-kart{background:transparent!important;box-shadow:none!important;border-radius:0!important;backdrop-filter:none!important;padding:22px 16px 24px!important;min-width:0;justify-content:flex-start}.bos-kart h1{font-size:21px!important;line-height:1.2!important}.bos-kart p{font-size:14.5px!important;line-height:1.55!important}.bos-kart a{min-height:42px!important;padding:0 16px!important;font-size:14px!important}.dolu-main{padding:14px 12px!important;gap:14px!important;min-width:0}}\n</style>', 1)
    # Bölümlere kimlik (menüden kaydırma)
    body = body.replace('<section class="kart gir" style="padding:22px;display:flex;flex-direction:column;gap:12px">\n      <div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0;font:650 20px \'Bricolage Grotesque\',sans-serif">Onayını',
                        '<section id="kanitlar" class="kart gir" style="padding:22px;display:flex;flex-direction:column;gap:12px">\n      <div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0;font:650 20px \'Bricolage Grotesque\',sans-serif">Onayını', 1)
    body = body.replace('<sc-for list="{{kuyruk}}"', '<sc-if value="{{kuyrukYok}}" hint-placeholder-val="{{ false }}"><p style="margin:0;font-size:15px;color:rgba(10,18,32,.6)">Bekleyen kanıt yok. Temiz kanıtları yapay zekâ kendisi onaylıyor.</p></sc-if><sc-for list="{{kuyruk}}"', 1)
    body = body.replace('</div></sc-for>\n    </section>\n  </div>\n</main>', '</div></sc-for><sc-if value="{{kuyrukFazla}}" hint-placeholder-val="{{ false }}"><p style="margin:0;font-size:14px;color:rgba(10,18,32,.6)">{{kuyrukFazla}}</p></sc-if>\n    </section>\n  </div>\n</main>', 1)
    # Boş durum + dolu main sınıfı
    body = body.replace('<main style=', '<main class="dolu-main" style=', 1)
    m = body.index('<main class="dolu-main" style=')
    body = body[:m] + '<sc-if value="{{bos}}" hint-placeholder-val="{{ false }}"><main class="kart bos-kart" style="padding:clamp(24px,4vw,40px);display:flex;flex-direction:column;gap:14px;align-items:flex-start"><h1 style="margin:0;font:700 clamp(26px,4vw,30px) \'Bricolage Grotesque\',sans-serif">{{bosBaslik}}</h1><p style="margin:0;font-size:17px;line-height:1.6;color:rgba(10,18,32,.7)">{{bosMetin}}</p><a href="{{bosLink}}" class="btn" style="display:inline-flex;align-items:center;min-height:48px;padding:0 22px;border-radius:999px;background:#0A1220;color:#F2F4F1;font:600 15px \'Bricolage Grotesque\',sans-serif;text-decoration:none">{{bosDugme}}</a></main></sc-if><sc-if value="{{dolu}}" hint-placeholder-val="{{ true }}">' + body[m:]
    e = body.index('</main>', body.index('<sc-if value="{{dolu}}"')) + len('</main>')
    body = body[:e] + '</sc-if>' + body[e:]
    extra = r"""
class Page extends Component {
  componentDidMount() {
    if (super.componentDidMount) super.componentDidMount();
    let lang = 'tr';
    try { const l = localStorage.getItem('erkam-lang'); lang = l === 'en' || l === 'tr' ? l : (/^tr\b/i.test(navigator.language || '') ? 'tr' : 'en'); } catch (e) {}
    document.documentElement.lang = lang;
    this.setState({ lang });
    Erkam.onChange((a) => {
      if (!a.user) { location.replace('giris.html?sonra=' + encodeURIComponent(location.pathname.slice(1) + location.hash)); return; }
      this.setState({ pr: a.profile || {} }); this.yukle();
    });
  }
  setState(p) {
    if (p && (p.lang === 'tr' || p.lang === 'en')) {
      try { localStorage.setItem('erkam-lang', p.lang); } catch (e) {}
      document.documentElement.lang = p.lang;
    }
    return super.setState(p);
  }
  async yukle() {
    try {
      const d = await Erkam.rpc('gelistirici_paneli');
      const yol = []; d.forEach((t) => t.kanitlar.forEach((k) => { if (k.durum === 'bekliyor' && k.dosya) yol.push(k.dosya); }));
      const url = {};
      if (yol.length) { const r = await Erkam.sb.storage.from('kanitlar').createSignedUrls(yol, 3600); (r.data || []).forEach((u) => { url[u.path] = u.signedUrl; }); }
      this.setState({ veri: d, url, yuklendi: true });
    } catch (e) { this.setState({ hata: Erkam.msg(e), yuklendi: true, veri: [] }); }
  }
  karar(id, onay) { Erkam.rpc('kanit_karar', { p_proof: id, p_onay: onay }).then(() => this.yukle()).catch((e) => alert(Erkam.msg(e))); }
  renderVals() {
    const v = super.renderVals();
    const S = this.state, D = S.veri || [], pr = S.pr || {};
    const EN = S.lang === 'en', T = (a, b) => (EN ? b : a);
    v.dilAria = T('Dil', 'Language');
    v.trOn = EN ? 'false' : 'true'; v.enOn = EN ? 'true' : 'false';
    v.setTr = () => this.setState({ lang: 'tr' }); v.setEn = () => this.setState({ lang: 'en' });
    v.trSt = EN ? 'background:transparent;color:rgba(10,18,32,.68)' : 'background:#0A1220;color:#F2F4F1';
    v.enSt = EN ? 'background:#0A1220;color:#F2F4F1' : 'background:transparent;color:rgba(10,18,32,.68)';
    v.dt = {}; ["Daily proofs", "12 main testers · Google’s minimum as dashed line", "Ready to apply to Google?", "Tester × day", "Proofs awaiting your review", "Auto-approved if you don’t review within 24 hours", "Approve", "Reject", "Your İmece points", "ready", "approved", "pending", "missing", "No pending proofs. AI approves clean proofs on its own.", "· Developer panel"].forEach((e, i) => { v.dt['d' + i] = EN ? e : ["Günlük kanıt", "12 asıl testçi · Google sınırı kesikli çizgi", "Google’a başvuruya hazır mısın?", "Testçi × gün", "Onayını bekleyen kanıtlar", "24 saat içinde bakmazsan kendiliğinden onaylanır", "Onayla", "Reddet", "İmece puanın", "hazır", "onaylı", "bekliyor", "eksik", "Bekleyen kanıt yok. Temiz kanıtları yapay zekâ kendisi onaylıyor.", "· Geliştirici paneli"][i]; });
    const puan = pr.puan || 0;
    v.puan = (puan > 0 ? '+' : '') + puan; v.puanAlt = puan < 0 ? T('Borcun her onaylı günle kapanıyor', 'Your debt shrinks with every approved day') : T('Başkalarını test ettikçe artar', 'Grows as you test others');
    v.bos = !!S.yuklendi && !D.length; v.dolu = !v.bos;
    v.bosBaslik = S.hata ? T('Bir sorun oldu', 'Something went wrong') : T('Henüz uygulaman yok', 'No apps yet');
    v.bosMetin = S.hata || T('Uygulamanı İmece’ye ekle; 15 testçi dolunca 14 günlük test başlar ve bu panel dolmaya başlar.', 'Add your app to İmece; when 15 testers join, the 14-day test starts and this panel fills up.');
    v.bosLink = 'imece.html'; v.bosDugme = T('Uygulamanı ekle', 'Add your app');
    const TS = D[Math.min(S.s || 0, Math.max(0, D.length - 1))];
    const bekleyen0 = TS ? TS.kanitlar.filter((k) => k.durum === 'bekliyor') : [];
    // Menü boş durumda da seçilen dilde ve gerçek öğelerle görünür
    v.menu = [['▦', T('Genel bakış', 'Overview'), '', 'top'], ['✓', T('Kanıtlar', 'Proofs'), bekleyen0.length ? String(bekleyen0.length) : '', 'kanitlar'], ['◎', 'İmece', '', 'imece.html'], ['⌂', T('Hesabım', 'My account'), '', 'hesap.html']]
      .map((m, i) => ({ i: m[0], l: m[1], rozet: m[2], st: i === (S.m || 0) ? 'background:#0A1220;color:#F2F4F1' : 'background:transparent;color:#0A1220',
        git: () => { if (m[3].endsWith('.html')) location.href = m[3]; else { this.setState({ m: i }); const el = document.getElementById(m[3]); if (el) el.scrollIntoView({ behavior: 'smooth' }); else window.scrollTo({ top: 0, behavior: 'smooth' }); } } }));
    v.sekmeler = D.map((t, i) => {
      const ic = Erkam.simgeUrl(t.simge);
      return { l: t.ad, ic, img: !!ic, git: () => this.setState({ s: i }),
        st: t === TS ? 'background:#0A1220;color:#F2F4F1' : 'background:#fff;color:#0A1220;box-shadow:inset 0 0 0 1px rgba(10,18,32,.12)' };
    });
    if (!TS) { v.appIc = ''; v.appImg = false; v.appNoImg = false; v.appL = ''; v.ozet = []; v.kuyruk = []; v.isi = []; v.baslik = T('Geliştirici paneli', 'Developer panel'); return v; }
    v.appIc = Erkam.simgeUrl(TS.simge); v.appImg = !!v.appIc; v.appNoImg = !v.appIc; v.appL = ((TS.ad || '')[0] || '?').toLocaleUpperCase('tr');
    const gun = TS.gun || 0, U = TS.uyeler, K = TS.kanitlar;
    const aktif = U.filter((u) => u.durum === 'aktif' || u.durum === 'bitirdi').length, yedek = U.filter((u) => u.durum === 'yedek').length;
    const onayli = K.filter((k) => k.durum === 'onay' || k.durum === 'oto_onay');
    const bekleyen = bekleyen0;
    const bugun = K.filter((k) => k.gun === gun).length;
    const gb = U.filter((u) => u.geri_bildirim).length;
    const DUR = { kayit: T('kayıt açık', 'sign-ups open'), suruyor: T(gun + '. gün', 'day ' + gun), durdu: T('durdu', 'paused'), bitti: T('tamamlandı', 'completed'), kapandi: T('kapandı', 'closed') };
    v.baslik = TS.ad + ' · ' + (DUR[TS.durum] || TS.durum);
    const yesil = 'background:#D1FAE5;color:#065F46', sari = 'background:#FEF3C7;color:#92400E', kirmizi = 'background:#FEE2E2;color:#991B1B';
    v.ozet = TS.durum === 'kayit' ? [
      { l: T('Kayıtlı testçi', 'Signed-up testers'), v: U.length + '/15', d: T('15 gerekli', '15 needed'), ds: U.length >= 15 ? yesil : sari, alt: T('Dolunca test herkes için aynı gün başlar', 'Test starts the same day for all when full') },
      { l: T('Sahiplik', 'Ownership'), v: TS.sahiplik ? '✓' : '…', d: TS.sahiplik ? T('onaylı', 'verified') : T('bekliyor', 'pending'), ds: TS.sahiplik ? yesil : sari, alt: TS.sahiplik ? T('Uygulaman vitrinde', 'Your app is live') : T('Doğrulanınca vitrine çıkar', 'Goes live once verified') }]
    : [
      { l: T('Aktif testçi', 'Active testers'), v: String(aktif), d: T('12 gerekli', '12 needed'), ds: aktif >= 12 ? yesil : kirmizi, alt: yedek + T(' yedek hazırda', ' spares ready') },
      { l: T('Bugünkü kanıt', 'Today’s proofs'), v: bugun + '/' + aktif, d: '%' + (aktif ? Math.round(bugun / aktif * 100) : 0), ds: bugun >= aktif ? yesil : sari, alt: T(gun + '. gün', 'day ' + gun) },
      { l: T('Onaylı kanıt', 'Approved proofs'), v: String(onayli.length), d: T('toplam', 'total'), ds: yesil, alt: T('Yapay zekâ ' + onayli.filter((k) => k.durum === 'oto_onay').length + ' tanesini kendisi onayladı', 'AI approved ' + onayli.filter((k) => k.durum === 'oto_onay').length + ' on its own') },
      { l: T('Bekleyen onay', 'Awaiting review'), v: String(bekleyen.length), d: T('24 saat', '24 hours'), ds: bekleyen.length ? kirmizi : yesil, alt: T('Sen bakmazsan kendiliğinden geçer', 'Auto-approved if you don’t review') }];
    // Günlük onaylı kanıt grafiği
    const g = Math.max(1, gun), veri = Array.from({ length: g }, (_, i) => K.filter((k) => k.gun === i + 1 && k.durum !== 'red').length);
    const X = (i) => 40 + i * 39, ust = Math.max(15, ...veri), Y = (n) => 190 - n / ust * 170;
    v.izgara = [0, Math.round(ust / 3), Math.round(ust * 2 / 3), ust].map((n) => ({ y: Y(n), ty: Y(n) + 4, l: String(n) })); v.sinirY = Y(12);
    v.cizgi = veri.map((n, i) => (i ? 'L' : 'M') + X(i) + ' ' + Y(n)).join(' ');
    v.alan = v.cizgi + ' L' + X(veri.length - 1) + ' 190 L' + X(0) + ' 190 Z';
    v.noktalar = gun ? veri.map((n, i) => ({ x: X(i), y: Y(n), r: i === veri.length - 1 ? 6 : 4, t: (i + 1) + T('. gün: ' + n + ' kanıt', ': ' + n + ' proofs') })) : [];
    v.gunler = Array.from({ length: 14 }, (_, i) => ({ x: X(i), l: String(i + 1), c: i + 1 === gun ? '#047857' : 'rgba(10,18,32,.45)', w: i + 1 === gun ? '700' : '400' }));
    // Hazırlık halkası: testçi, gün, geri bildirim eşit ağırlıkta
    const oran = (Math.min(aktif, 12) / 12 + Math.min(TS.durum === 'bitti' ? 14 : Math.max(0, gun - 1), 14) / 14 + Math.min(gb, 12) / 12) / 3;
    v.yuzde = EN ? Math.round(oran * 100) + '%' : '%' + Math.round(oran * 100); v.halka = (2 * Math.PI * 58 * oran).toFixed(1) + ' 400';
    v.sartlar = [{ l: T('12+ testçi', '12+ testers'), v: aktif + (aktif >= 12 ? ' ✓' : ''), c: aktif >= 12 ? 'color:#047857' : 'color:#B45309' },
      { l: T('14 gün kesintisiz', '14 days in a row'), v: (TS.durum === 'bitti' ? 14 : gun) + ' / 14', c: TS.durum === 'bitti' ? 'color:#047857' : 'color:#B45309' },
      { l: T('Geri bildirim', 'Feedback'), v: gb + ' / 12', c: gb >= 12 ? 'color:#047857' : 'color:rgba(10,18,32,.5)' }];
    // Testçi × gün ısı haritası
    const RK = { o: 'background:#10B981', b: 'background:#F0C060', e: 'background:#F87171', g: 'background:#E6EBE6' };
    v.isi = U.filter((u) => u.durum !== 'kayitli').map((u) => ({ ad: u.ad, h: Array.from({ length: 14 }, (_, d) => {
      const k = K.find((x) => x.uye === u.uye && x.gun === d + 1);
      const tur = !k ? (d + 1 < gun && u.durum !== 'yedek' ? 'e' : 'g') : (k.durum === 'onay' || k.durum === 'oto_onay') ? 'o' : k.durum === 'bekliyor' ? 'b' : 'e';
      return { st: RK[tur], t: u.ad + ' · ' + (d + 1) + T('. gün · ', ' · ') + (EN ? { o: 'approved', b: 'pending', e: 'missing', g: 'not yet' } : { o: 'onaylı', b: 'bekliyor', e: 'eksik', g: 'henüz değil' })[tur] }; }) }));
    // Onay kuyruğu
    const ad = (id) => (U.find((u) => u.uye === id) || {}).ad || 'Testçi';
    v.kuyrukFazla = bekleyen.length > 6 ? '+' + (bekleyen.length - 6) + T(' kanıt daha; önce bunlara bak.', ' more proofs; review these first.') : '';
    v.kuyruk = bekleyen.slice(0, 6).map((k) => { const kal = 24 - Math.floor((Date.now() - new Date(k.zaman)) / 36e5);
      return { ad: ad(k.uye), gun: k.gun, not: k.neden ? T('Yapay zekâ: ', 'AI: ') + k.neden : T('Yapay zekâ henüz bakmadı ya da emin olamadı', 'AI hasn’t checked yet or wasn’t sure'),
        kalan: kal > 0 ? kal + T(' saat kaldı', 'h left') : T('birazdan kendiliğinden onaylanır', 'will be auto-approved soon'), img: (S.url || {})[k.dosya] || '',
        onay: () => this.karar(k.id, true), red: () => this.karar(k.id, false) }; });
    v.kuyrukYok = !bekleyen.length;
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
"""
    helmet = '<meta name="robots" content="noindex, nofollow">\n' + helmet
    page('gelistirici.html', 'Geliştirici paneli — Erkam İmece', 'İmece testinin günlük kanıtları ve analitiği.', helmet, body, script, extra, pre=AUTH)


def build_login():
    helmet, body, script = split(SRC / 'GirisYeni.dc.html')
    a0 = '<div style="position:relative;width:100%;min-height:100%;height:auto;flex:1;'
    assert a0 in body
    body = body.replace(a0, '<div class="kartg" style="position:relative;width:100%;height:100vh;min-height:560px;flex:1;', 1)
    body = body.replace('min-height:760px;display:flex;padding:0;', 'min-height:100vh;display:flex;padding:0;', 1)
    g1 = body.index('Google ile devam et</button>')
    b1 = body.rindex('<button type="button" class="btn"', 0, g1)
    body = body[:b1] + '<button type="button" class="btn" onClick="{{google}}" disabled="{{mesgul}}"' + body[b1 + len('<button type="button" class="btn"'):]
    body = body.replace('<input class="alan" placeholder="e-posta adresin">', '<input id="gm1" class="alan" type="email" autocomplete="email" placeholder="e-posta adresin">', 1)
    body = body.replace('<input class="alan" placeholder="e-posta adresin">', '<input id="gm2" class="alan" type="email" autocomplete="email" placeholder="e-posta adresin">', 1)
    B = '<button type="button" class="btn" style="min-height:52px;border-radius:14px;border:0;background:linear-gradient(135deg,#10B981,#047857);'
    body = body.replace(B, B.replace('class="btn"', 'class="btn" onClick="{{bag1}}" disabled="{{mesgul}}"'), 1)
    body = body.replace(B, B.replace('class="btn"', 'class="btn" onClick="{{bag2}}" disabled="{{mesgul}}"'), 1)
    G = '<button type="button" class="btn" style="min-height:52px;border-radius:14px;border:1px solid rgba(10,18,32,.15);background:#fff;'
    body = body.replace(G, G.replace('class="btn"', 'class="btn" onClick="{{google}}" disabled="{{mesgul}}"'), 1)
    body = body.replace('Kullanım koşullarını ve KVKK metnini', '<a href="yasal.html#kosul" style="color:inherit">Kullanım koşullarını</a> ve <a href="yasal.html#kvkk" style="color:inherit">KVKK metnini</a>', 1)
    kutu = '<sc-if value="{{mesaj}}" hint-placeholder-val="{{ false }}"><div role="status" style="padding:12px 14px;border-radius:12px;font-size:15px;line-height:1.5;{{mesajSt}}">{{mesaj}}</div></sc-if>'
    body = body.replace('<input id="gm1"', '<div id="ts1" style="min-height:65px"></div><input id="gm1"', 1).replace('<input id="gm2"', '<div id="ts2" style="min-height:65px"></div><input id="gm2"', 1)
    for etiket in ['Giriş bağlantısı gönder</button>', 'Hesabımı aç</button>']:
        k = body.index(etiket) + len(etiket); body = body[:k] + kutu + body[k:]
    GT = [('Google ile devam et', 'Continue with Google'), ('Google ile hesap aç', 'Sign up with Google'), ('Giriş bağlantısı gönder', 'Send sign-in link'),
          ('Hesabımı aç', 'Create my account'), ('Google ile tek dokunuş ya da e-postana giriş bağlantısı.', 'One tap with Google, or a sign-in link to your email.'),
          ('Ücretsiz. Şifre yok; Google ya da e-posta yeter.', 'Free. No password; Google or email is enough.'), ('ya da', 'or'),
          ('Devam ederek', 'By continuing you accept the'), ('Kullanım koşullarını', 'Terms of use'), ('KVKK metnini', 'Privacy notice'), ('kabul edersin.', '.'), (' ve ', ' and ')]
    for i, (tr, en) in enumerate(GT):
        k = '>' + tr + '<'
        if k in body: body = body.replace(k, '>{{gt.g%d}}<' % i); continue
        k = '>' + tr + ' <'
        if k in body: body = body.replace(k, '>{{gt.g%d}} <' % i, 1); continue
        k = '> ' + tr + '<'
        if k in body: body = body.replace(k, '> {{gt.g%d}}<' % i, 1); continue
        if tr == ' ve ': body = body.replace('</a> ve <a', '</a>{{gt.g%d}}<a' % i, 1); continue
        if tr == 'Devam ederek': body = body.replace('>Devam ederek <a', '>{{gt.g%d}} <a' % i, 1); continue
        if tr == 'kabul edersin.': body = body.replace('</a> kabul edersin.<', '</a> {{gt.g%d}}<' % i, 1); continue
    body = body.replace('placeholder="e-posta adresin"', 'placeholder="{{gt.ph}}"')
    body = body.replace('<h2 style="margin:0;font:700 30px \'Bricolage Grotesque\',sans-serif;letter-spacing:-.02em">Giriş yap</h2>', '<h2 style="margin:0;font:700 30px \'Bricolage Grotesque\',sans-serif;letter-spacing:-.02em">{{gt.h1}}</h2>', 1)
    body = body.replace('<h2 style="margin:0;font:700 30px \'Bricolage Grotesque\',sans-serif;letter-spacing:-.02em">Hesap oluştur</h2>', '<h2 style="margin:0;font:700 30px \'Bricolage Grotesque\',sans-serif;letter-spacing:-.02em">{{gt.h2}}</h2>', 1)
    body = body.replace('<div style="box-sizing:border-box;min-height:100vh', '<div style="position:fixed;top:14px;right:14px;z-index:9;display:flex;gap:6px"><button type="button" class="btn" onClick="{{trSec}}" style="min-height:34px;padding:0 12px;border-radius:999px;border:0;font:600 13px \'Bricolage Grotesque\',sans-serif;{{trSt}}">TR</button><button type="button" class="btn" onClick="{{enSec}}" style="min-height:34px;padding:0 12px;border-radius:999px;border:0;font:600 13px \'Bricolage Grotesque\',sans-serif;{{enSt}}">EN</button></div><div style="box-sizing:border-box;min-height:100vh', 1)
    # Google simgesi + "ya da" ayırıcısı hesap oluştur formunda da
    svg = body[body.index('<svg width="20" height="20" viewBox="0 0 48 48"'):]
    svg = svg[:svg.index('</svg>') + 6]
    ayr = '<div style="display:flex;align-items:center;gap:10px;font-size:13px;color:rgba(10,18,32,.5)"><span style="flex:1;height:1px;background:rgba(10,18,32,.12)"></span>{{gt.g6}}<span style="flex:1;height:1px;background:rgba(10,18,32,.12)"></span></div>'
    body = body.replace('<b style="color:#4285F4">G</b> {{gt.g1}}</button>', svg + ' {{gt.g1}}</button>' + ayr, 1)
    # Turnstile kutuları çizimde silinmesin
    body = body.replace('<div id="ts1" style="min-height:65px">', '<div id="ts1" data-static="1" style="min-height:65px">', 1)
    body = body.replace('<div id="ts2" style="min-height:65px">', '<div id="ts2" data-static="1" style="min-height:65px">', 1)
    # erişilebilirlik
    body = body.replace('<input id="gm1"', '<input id="gm1" aria-label="{{gt.ph}}" enterkeyhint="send"', 1).replace('<input id="gm2"', '<input id="gm2" aria-label="{{gt.ph}}" enterkeyhint="send"', 1)
    body = body.replace('href="yasal.html#kosul" style', 'href="yasal.html#kosul" target="_blank" rel="noopener" style').replace('href="yasal.html#kvkk" style', 'href="yasal.html#kvkk" target="_blank" rel="noopener" style')
    body = body.replace('</a> {{gt.g10}}<', '</a>{{gt.g10}}<')
    # logo ana sayfaya gider
    k = body.index('<img src="/_blob/b706b63c8629d38ffc5a1c1279bbc6dc"'); a = body.rindex('<span ', 0, k); b = body.index('</span>', k)
    body = body[:a] + '<a href="/" aria-label="Erkam ana sayfa" class="logo-a" ' + body[a + 6:b] + '</a>' + body[b + 7:]
    # dil düğmeleri: görünür hap çerçeve
    body = body.replace('<div style="position:fixed;top:14px;right:14px;z-index:9;display:flex;gap:6px">', '<div style="position:fixed;top:14px;right:14px;z-index:9;display:flex;gap:2px;padding:3px;border-radius:999px;background:rgba(255,255,255,.92);border:1px solid rgba(10,18,32,.12);box-shadow:0 4px 14px rgba(0,0,0,.08)">', 1)
    helmet = helmet.replace('</style>', CSS_GIRIS + '</style>', 1)
    extra = 'const GT_TR = ' + json.dumps([t.strip() for t, _ in GT], ensure_ascii=False) + ', GT_EN = ' + json.dumps([e for _, e in GT], ensure_ascii=False) + ';\n' + (ROOT / 'src' / 'giris_page.js').read_text(encoding='utf-8')
    page('giris.html', 'Giriş — Erkam', 'Erkam İmece’ye Google ya da e-posta ile gir.', helmet, body, script, extra, pre=AUTH)

CSS_GIRIS = """
.form.kapali,.pano.kapali{visibility:hidden;transition:opacity .5s,transform .5s,visibility 0s linear .5s}
.alan:focus-visible{border-color:#10B981!important;box-shadow:0 0 0 3px rgba(16,185,129,.22)}
.btn:focus-visible{outline:2px solid #10B981;outline-offset:2px}
.btn:disabled{opacity:.6;cursor:not-allowed}
.logo-a{color:inherit;text-decoration:none}
@media (min-width:921px){.form{padding-left:clamp(24px,3vw,48px)!important;padding-right:clamp(24px,3vw,48px)!important}}
@media (max-width:920px){
 .kartg{height:auto!important;display:flex;flex-direction:column}
 .akis,.top{display:none!important}
 .pano{order:-1;position:static!important;width:auto!important;padding:28px 24px!important;background:linear-gradient(135deg,#10B981,#047857 55%,#064E3B);transform:none!important;transition:none!important}
 .pano.kapali,.form.kapali{display:none!important}
 .form{position:static!important;width:auto!important;transform:none!important;padding:24px!important;transition:none!important}
}
"""

def build_itiraz():
    helmet, body, script = split(SRC / 'ImeceItiraz.dc.html')
    R = [
        # Sol: reddedilen kanıtlar listesi
        ('<div class="kart gir" style="padding:26px;display:flex;flex-direction:column;gap:18px">', '<sc-if value="{{redYok}}" hint-placeholder-val="{{ false }}"><div class="kart" style="padding:22px 26px;font-size:16px;color:rgba(10,18,32,.7)">İtiraz edilecek kanıtın yok. Onaylanmayan bir kanıt olursa burada görünür; 3 gün içinde itiraz edebilirsin.</div></sc-if><sc-for list="{{redler}}" as="r" hint-placeholder-count="1"><div class="kart gir" style="padding:26px;display:flex;flex-direction:column;gap:18px">'),
        ('<span style="width:74px;aspect-ratio:9/16;flex:none;border-radius:12px;background:linear-gradient(170deg,#1E3A5F,#0A1220);box-shadow:0 10px 24px -12px rgba(0,0,0,.5)"></span>',
         '<a href="{{r.img}}" target="_blank" rel="noopener" style="width:74px;aspect-ratio:9/16;flex:none;border-radius:12px;overflow:hidden;background:linear-gradient(170deg,#1E3A5F,#0A1220);box-shadow:0 10px 24px -12px rgba(0,0,0,.5);display:block"><sc-if value="{{r.img}}" hint-placeholder-val="{{ false }}"><img src="{{r.img}}" alt="Kanıt" style="width:100%;height:100%;object-fit:cover;display:block"></sc-if></a>'),
        ('Hesap Defteri · 6. gün</h2>', '{{r.baslik}}</h2>'),
        ('Gerekçe: <i>Görselde başka bir uygulama görünüyor.</i>', 'Gerekçe: <i>{{r.neden}}</i>'),
        ('<textarea class="alan" placeholder=', '<textarea id="{{r.alanId}}" class="alan" maxlength="500" placeholder='),
        ('<span style="font-size:13px;color:rgba(10,18,32,.55)">İstersen yeni bir ekran görüntüsü de ekleyebilirsin.</span>', '<span style="font-size:13px;color:rgba(10,18,32,.55)">{{r.ekDurum}}</span>'),
        ('<button type="button" class="btn" style="min-height:48px;padding:0 22px;border-radius:999px;border:0;background:linear-gradient(135deg,#10B981,#047857);', '<button type="button" class="btn" onClick="{{r.gonder}}" disabled="{{mesgul}}" style="min-height:48px;padding:0 22px;border-radius:999px;border:0;background:linear-gradient(135deg,#10B981,#047857);'),
        ('<button type="button" class="btn" style="min-height:48px;padding:0 18px;border-radius:999px;border:1px solid rgba(10,18,32,.15);background:#fff;', '<button type="button" class="btn" onClick="{{r.ekle}}" style="min-height:48px;padding:0 18px;border-radius:999px;border:1px solid rgba(10,18,32,.15);background:#fff;'),
        ('Testte en fazla 2 itiraz hakkın var.</span>\n    </div>\n  </div>', 'Testte en fazla 2 itiraz hakkın var.</span>\n    </div>\n  </div></sc-for>'),
        # İtiraz durumları
        ('<div class="kart gir" style="padding:22px 26px;display:flex;flex-direction:column;gap:14px;animation-delay:.08s">', '<sc-for list="{{benim}}" as="b" hint-placeholder-count="1"><div class="kart gir" style="padding:22px 26px;display:flex;flex-direction:column;gap:14px;animation-delay:.08s">'),
        ('<b style="font:650 18px \'Bricolage Grotesque\',sans-serif">İtirazın oylanıyor</b><span style="padding:4px 10px;border-radius:999px;background:#FEF3C7;color:#92400E;font:600 12px \'Bricolage Grotesque\',sans-serif">31 saat kaldı</span>',
         '<b style="font:650 18px \'Bricolage Grotesque\',sans-serif">{{b.baslik}}</b><span style="padding:4px 10px;border-radius:999px;font:600 12px \'Bricolage Grotesque\',sans-serif;{{b.etiketSt}}">{{b.etiket}}</span>'),
        ('<sc-for list="{{oyNokta}}" as="o"', '<sc-for list="{{b.nokta}}" as="o"'),
        ('<span>2 / 3 kıdemli oy verdi · 2 haklı</span><span>Karar: 2 haklı oyla</span>', '<span>{{b.oy}} / 3 kıdemli oy verdi</span><span>Karar: 2 aynı oyla</span>'),
        ('Haklı çıkarsan gün onaylanır ve +1 puan alırsın.</p>\n  </div>', 'Haklı çıkarsan gün onaylanır ve +1 puan alırsın.</p>\n  </div></sc-for>'),
        # Sağ: kıdemli
        ('<div class="kart gir" style="padding:18px 22px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px">', '<sc-if value="{{kidemliDegil}}" hint-placeholder-val="{{ false }}"><div class="kart" style="padding:22px 26px;font-size:16px;line-height:1.55;color:rgba(10,18,32,.7)">Oylama kıdemli üyelere açık. Bir testi baştan sona bitirip güvenin 80 ve üstündeyse kendiliğinden kıdemli olursun.</div></sc-if><sc-if value="{{kidemli}}" hint-placeholder-val="{{ true }}"><div class="kart gir" style="padding:18px 22px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px">'),
        ('<div style="font:700 28px \'Bricolage Grotesque\',sans-serif">3</div><div style="font-size:13px;color:rgba(10,18,32,.6)">oyunu bekliyor</div>', '<div style="font:700 28px \'Bricolage Grotesque\',sans-serif">{{kBekleyen}}</div><div style="font-size:13px;color:rgba(10,18,32,.6)">oyunu bekliyor</div>'),
        ('color:#047857">%86</div>', 'color:#047857">{{kUyum}}</div>'),
        ('color:#B45309">+14</div><div style="font-size:13px;color:rgba(10,18,32,.6)">güven puanın (oylardan)</div>', 'color:#B45309">{{kGuven}}</div><div style="font-size:13px;color:rgba(10,18,32,.6)">güven puanın</div>'),
        ('<span style="width:70px;aspect-ratio:9/16;border-radius:10px;background:linear-gradient(170deg,#1E3A5F,#0A1220)"></span><span style="font-size:11px;color:rgba(10,18,32,.55)">Kanıt</span>',
         '<a href="{{i.img}}" target="_blank" rel="noopener" style="width:70px;aspect-ratio:9/16;border-radius:10px;overflow:hidden;background:linear-gradient(170deg,#1E3A5F,#0A1220);display:block"><sc-if value="{{i.img}}" hint-placeholder-val="{{ false }}"><img src="{{i.img}}" alt="Kanıt" style="width:100%;height:100%;object-fit:cover;display:block"></sc-if></a><span style="font-size:11px;color:rgba(10,18,32,.55)">Kanıt</span>'),
        ('<span style="width:70px;aspect-ratio:9/16;border-radius:10px;background:linear-gradient(170deg,#0E7A5A,#06281F)"></span><span style="font-size:11px;color:rgba(10,18,32,.55)">Örnek ekran</span>',
         '<a href="{{i.ornekImg}}" target="_blank" rel="noopener" style="width:70px;aspect-ratio:9/16;border-radius:10px;overflow:hidden;background:linear-gradient(170deg,#0E7A5A,#06281F);display:block"><sc-if value="{{i.ornekImg}}" hint-placeholder-val="{{ false }}"><img src="{{i.ornekImg}}" alt="Örnek ekran" style="width:100%;height:100%;object-fit:cover;display:block"></sc-if></a><span style="font-size:11px;color:rgba(10,18,32,.55)">Örnek ekran</span>'),
        ('Çoğunlukla aynı oyu veren kıdemlilerin güveni artar.</p>', 'Çoğunlukla aynı oyu veren kıdemlilerin güveni artar.</p><sc-if value="{{kuyrukYok}}" hint-placeholder-val="{{ false }}"><p style="margin:0;font-size:15px;color:rgba(10,18,32,.6)">Şu an oyunu bekleyen itiraz yok.</p></sc-if></sc-if>'),
        ('<p style="margin:0;font:600 14px \'Bricolage Grotesque\',sans-serif;color:#047857">Testçi · Testlerim</p>', '<p style="margin:0;font:600 14px \'Bricolage Grotesque\',sans-serif;color:#047857"><a href="index.html" style="color:inherit">Erkam</a> · <a href="imece.html" style="color:inherit">İmece</a> · İtirazlarım</p><sc-if value="{{mesaj}}" hint-placeholder-val="{{ false }}"><div role="status" style="padding:12px 16px;border-radius:14px;{{mesajSt}}">{{mesaj}}</div></sc-if>'),
    ]
    for a, b in R:
        assert a in body, a[:70]
        body = body.replace(a, b, 1)
    body += '<input type="file" id="ek-dosya" accept="image/*" hidden>'
    helmet = '<meta name="robots" content="noindex, nofollow">\n' + helmet
    extra = (ROOT / 'src' / 'itiraz_page.js').read_text(encoding='utf-8')
    page('itiraz.html', 'İtirazlar — Erkam İmece', 'Onaylanmayan kanıta itiraz ve kıdemli oylaması.', helmet, body, script, extra, pre=AUTH)

def build_waitlist():
    helmet, body, script = split(SRC / 'ImeceSira.dc.html')
    i = body.index('<section aria-labelledby="l-title"'); j = body.index('</section>', i) + len('</section>')
    body = body[:i] + body[j:]
    body = body.replace('grid-template-columns: repeat(auto-fit, minmax(min(100%, 560px), 1fr))', 'grid-template-columns: minmax(0, 720px); justify-content: center')
    rep = [
        ('İmece · deneme dolu olduğunda (21. kişiden sonra)', '<a href="index.html">Erkam</a> · {{t.ust}}'),
        ('Deneme turu · 20 / 20 dolu', '{{t.rozet}}'),
        ('Sıradasın. Yer açılınca ilk sen girersin.', '{{t.baslik}}'),
        ("İmece'yi önce 20 kişiyle deniyoruz ki kurallar herkes için düzgün işlesin. Hesabın açıldı, sıran kayıtlı. Kapılar açılınca sana e-posta göndereceğiz.", '{{t.metin}}'),
        ('>Sıran<', '>{{t.sira}}<'), ('>Bekleyen<', '>{{t.bekleyen}}<'),
        ('Beklerken hazırlan', '{{t.hazir}}'),
        ('İmece Google Grubuna şimdiden katıl.', '{{t.m1}}'), ('Uygulamanın gizlilik sayfasını hazırla.', '{{t.m2}}'),
        ('İmece kurallarını oku; 14 gün, her gün bir kanıt.', '{{t.m3}}'),
        ('<a href="#" style="display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border-radius: 999px; background: #10B981;', '<a href="https://groups.google.com/g/erkam-imece" target="_blank" rel="noopener" style="display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border-radius: 999px; background: #10B981;'),
        ('>Google Grubuna katıl<', '>{{t.grup}}<'),
        ('<a href="#" style="display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border-radius: 999px; box-shadow:', '<a href="yasal.html#imece" style="display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border-radius: 999px; box-shadow:'),
        ('>İmece kuralları<', '>{{t.kural}}<'),
    ]
    for a, b in rep:
        assert a in body, a
        body = body.replace(a, b, 1)
    k = body.index('<span style="align-self: flex-start; padding: 6px 12px')
    e = body.index('</span>', k) + len('</span>')
    rozet = body[k:e].replace('align-self: flex-start; ', '')
    body = body[:k] + '<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px">' + rozet + '<span style="display: flex; gap: 8px"><button type="button" class="btn" onClick="{{tr}}" aria-pressed="{{trOn}}" style="min-height: 36px; padding: 0 12px; border-radius: 999px; border: 0; {{trSt}}">TR</button><button type="button" class="btn" onClick="{{en}}" aria-pressed="{{enOn}}" style="min-height: 36px; padding: 0 12px; border-radius: 999px; border: 0; {{enSt}}">EN</button></span></div>' + body[e:]
    extra = r"""
class Page extends Component {
  componentDidMount() {
    try { const l = localStorage.getItem('erkam-lang'); if (l === 'en' || l === 'tr') this.setState({ lang: l }); } catch (e) {}
    Erkam.onChange(async (a) => {
      if (!a.user) { location.replace('giris.html?sonra=' + encodeURIComponent(location.pathname.slice(1) + location.hash)); return; }
      try { const d = (await Erkam.rpc('kayit_durumu'))[0] || {}; if (!d.bekleme) { location.replace('imece.html'); return; } this.setState({ d }); } catch (e) {}
    });
  }
  setLang(l) { try { localStorage.setItem('erkam-lang', l); } catch (e) {} document.documentElement.lang = l; this.setState({ lang: l }); }
  renderVals() {
    const v = super.renderVals();
    const en = this.state.lang === 'en', T = (a, b) => en ? b : a, d = this.state.d || {};
    const L = d.limit_ || 20;
    v.sira = d.sira ? String(d.sira) : '…'; v.bekleyen = d.bekleyen != null ? String(d.bekleyen) : '…';
    v.t = { ust: T('İmece', 'İmece'), rozet: T('Deneme turu · ' + L + ' / ' + L + ' dolu', 'Trial round · ' + L + ' / ' + L + ' full'),
      baslik: T('Sıradasın. Yer açılınca ilk sen girersin.', 'You’re in line. You’ll get in as soon as a spot opens.'),
      metin: T('İmece’yi önce ' + L + ' kişiyle deniyoruz ki kurallar herkes için düzgün işlesin. Hesabın açıldı, sıran kayıtlı. Sıran gelince bu sayfa seni kendiliğinden İmece’ye alır; Telegram grubundan da duyuracağız.', 'We’re trying İmece with ' + L + ' people first so the rules work well for everyone. Your account is open and your place is saved. When your turn comes, this page takes you into İmece; we’ll also announce it in the Telegram group.'),
      sira: T('Sıran', 'Your place'), bekleyen: T('Bekleyen', 'Waiting'), hazir: T('Beklerken hazırlan', 'Get ready while you wait'),
      m1: T('İmece Google Grubuna şimdiden katıl.', 'Join the İmece Google Group now.'), m2: T('Uygulamanın gizlilik sayfasını hazırla.', 'Prepare your app’s privacy page.'),
      m3: T('İmece kurallarını oku; 14 gün, her gün bir kanıt.', 'Read the İmece rules: 14 days, one proof a day.'),
      grup: T('Google Grubuna katıl', 'Join the Google Group'), kural: T('İmece kuralları', 'İmece rules') };
    const on = 'background:#F2F4F1;color:#0A1220', off = 'background:transparent;color:rgba(242,244,241,.7);box-shadow:inset 0 0 0 1px rgba(242,244,241,.3)';
    v.tr = () => this.setLang('tr'); v.en = () => this.setLang('en');
    v.trOn = en ? 'false' : 'true'; v.enOn = en ? 'true' : 'false'; v.trSt = en ? off : on; v.enSt = en ? on : off;
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
"""
    helmet = '<meta name="robots" content="noindex, nofollow">\n' + helmet
    page('sira.html', 'Sıradasın — Erkam İmece', 'İmece deneme turu dolu; sıran kayıtlı.', helmet, body, script, extra, pre=AUTH)


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / 'static', OUT)
    (OUT / 'js').mkdir(exist_ok=True)
    shutil.copy(ROOT / 'src' / 'mini.js', OUT / 'js' / 'mini.js')
    shutil.copy(ROOT / 'src' / 'erkam.js', OUT / 'js' / 'erkam.js')
    shutil.copy(ROOT / 'src' / 'vendor' / 'supabase.js', OUT / 'js' / 'supabase.js')
    build_home()
    build_legal()
    build_account()
    build_imece()
    build_admin()
    build_waitlist()
    build_dev()
    build_login()
    build_itiraz()
    print('Site hazır:', OUT)


if __name__ == '__main__':
    main()
