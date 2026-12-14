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
    extra = r'''
class Page extends Component {
  componentDidMount() {
    try { const l = localStorage.getItem('erkam-lang'); if (l === 'en' || l === 'tr') this.setState({ lang: l }); } catch (e) {}
    try { const c = localStorage.getItem('erkam-cerez'); if (c) this.setState({ ck: 'no', ckPref: JSON.parse(c) }); } catch (e) {}
    if (super.componentDidMount) super.componentDidMount();
    Erkam.onChange((a) => this.setState({ signedIn: !!a.user, me: a.profile, meMail: a.user ? a.user.email : '', lgBusy: false }));
    if (/[?&]giris=1/.test(location.search)) { this.setState({ loginOpen: true }); try { history.replaceState(null, '', location.pathname); } catch (e) {} }
  }
  setState(p) {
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
    # Veri düğmeleri: e-postayla talep
    sub('<button type="button" style="height:46px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(242,244,241,.4)', '<button type="button" onClick="{{askData}}" style="height:46px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(242,244,241,.4)')
    sub('<button type="button" style="height:46px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(248,113,113,.55)', '<button type="button" onClick="{{askDelete}}" style="height:46px;padding:0 20px;border-radius:999px;border:1.5px solid rgba(248,113,113,.55)')
    # Çıkış düğmesi profil bölümüne
    sub('<h3 ', '<h3 ', 1)
    k = body.index('{{tx.k36}}')
    k = body.rindex('<section', 0, k)
    body = body[:k] + '<p style="margin:0 0 24px"><button type="button" onClick="{{signOut}}" class="lnk" style="border:0;background:none;color:rgba(242,244,241,.8);font:inherit;font-size:16px;cursor:pointer;padding:0">{{outL}}</button></p>' + body[k:]
    extra = r"""
class Page extends Component {
  componentDidMount() {
    try { const l = localStorage.getItem('erkam-lang'); if (l === 'en' || l === 'tr') this.setState({ lang: l }); } catch (e) {}
    Erkam.onChange(async (a) => {
      if (!a.user) { location.replace('index.html?giris=1'); return; }
      const p = a.profile || {};
      this.setState({ me: a.user, pr: p, notif: { mail: p.hatirlatma !== false, news: false } });
      const r = await Erkam.sb.from('test_members').select('durum,kazanilan,test:tests(durum,baslangic,app:apps(ad))').eq('uye', a.user.id);
      this.setState({ my: r.data || [] });
    });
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
      const d = m.test.baslangic ? Math.min(14, Math.max(1, Math.floor((Date.now() - new Date(m.test.baslangic)) / 864e5) + 1)) : 0;
      return { n, dev: m.durum === 'yedek' ? T('Yedektesin', 'You are a spare') : (d ? T('Test sürüyor', 'Test running') : T('15 kişi bekleniyor', 'Waiting for 15 people')),
        col: COLS[i % COLS.length], L: (n[0] || '?').toLocaleUpperCase('tr'), pct: Math.round(d / 14 * 100) + '%',
        day: d ? T('14 günün ' + d + '. günü', 'Day ' + d + ' of 14') : T('Henüz başlamadı', 'Not started yet'),
        held: T(m.kazanilan + ' puan kazandın', m.kazanilan + ' points earned') };
    });
    v.outL = T('Çıkış yap', 'Sign out');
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
    print('Site hazır:', OUT)


if __name__ == '__main__':
    main()
