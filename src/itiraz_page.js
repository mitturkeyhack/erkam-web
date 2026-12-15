const IT_EN = {
  'İmece': 'İmece', '· İtirazlarım': '· My appeals',
  'İtiraz edilecek kanıtın yok. Onaylanmayan bir kanıt olursa burada görünür; 3 gün içinde itiraz edebilirsin.': 'No proofs to appeal. If a proof is rejected it shows up here; you can appeal within 3 days.',
  'Onaylanmadı': 'Not approved', 'Gerekçe:': 'Reason:', 'Neden haksız?': 'Why is it wrong?', '(kısa yaz)': '(keep it short)',
  'İtiraz et': 'Appeal', 'Görüntü ekle': 'Add image', 'Testte en fazla 2 itiraz hakkın var.': 'You can appeal at most twice per test.',
  'Karar: 2 aynı oyla': 'Decision: 2 matching votes',
  'Kimin ne oy verdiğini görmezsin. 48 saatte 3 oy toplanmazsa yönetici karar verir. Haklı çıkarsan gün onaylanır ve +1 puan alırsın.': 'You won’t see who voted what. If 3 votes aren’t in within 48 hours, an admin decides. If you’re right, the day is approved and you get +1 point.',
  'Kıdemli üye · İtirazlar': 'Senior member · Appeals',
  'Oylama kıdemli üyelere açık. Bir testi baştan sona bitirip güvenin 80 ve üstündeyse kendiliğinden kıdemli olursun.': 'Voting is open to senior members. Finish a test from start to end with trust 80+ and you become senior automatically.',
  'oyunu bekliyor': 'awaiting your vote', 'çoğunlukla aynı oy': 'mostly matching votes', 'güven puanın': 'your trust points',
  'güven puanın (oylardan)': 'your trust points (from votes)', 'Kanıt': 'Proof', 'Örnek ekran': 'Example screen',
  '✓ Testçi haklı': '✓ Tester is right', '✕ Ret doğru': '✕ Rejection is right',
  'Testçinin ve geliştiricinin adı gizli. Kendi uygulamanın ya da kendi testinin itirazları sana gelmez. Çoğunlukla aynı oyu veren kıdemlilerin güveni artar.': 'Tester and developer names are hidden. Appeals for your own app or test never reach you. Seniors who mostly vote with the majority gain trust.',
  'Şu an oyunu bekleyen itiraz yok.': 'No appeals waiting for your vote right now.',
  'Görüntü okunamadı.': 'Couldn’t read the image.', 'Neden haksız olduğunu kısaca yaz (en az 5 harf).': 'Briefly write why it’s wrong (at least 5 letters).',
  'İtirazın alındı. Kıdemli üyeler 48 saat içinde karar verecek.': 'Appeal received. Senior members will decide within 48 hours.',
  'Oyun kaydedildi. Teşekkürler!': 'Vote saved. Thanks!', 'Geliştirici ya da yönetici onaylamadı.': 'The developer or an admin didn’t approve it.',
  'Yeni görüntü eklendi ✓': 'New image added ✓', 'İstersen yeni bir ekran görüntüsü de ekleyebilirsin.': 'You can also add a new screenshot.',
  'Oylanıyor': 'Voting', 'Yöneticide': 'With admin', 'Haklı bulundun ✓': 'You were right ✓', 'İtirazın oylanıyor': 'Your appeal is being voted on',
  'Testçi · Testlerim': 'Tester · My tests', 'Hesabım': 'My account'
};
function itCevir() {
  let l = null; try { l = localStorage.getItem('erkam-lang'); } catch (e) {}
  if (l !== 'en' && !(l == null && !/^tr\b/i.test(navigator.language || ''))) return;
  document.documentElement.lang = 'en';
  const w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const t = n.nodeValue.trim(); if (!t) continue;
    if (IT_EN[t]) n.nodeValue = n.nodeValue.replace(t, IT_EN[t]);
    else { const m = t.match(/^(.*) · (\d+)\. gün$/); if (m) n.nodeValue = m[1] + ' · day ' + m[2];
      const k = t.match(/^(\d+) \/ 3 kıdemli oy verdi$/); if (k) n.nodeValue = k[1] + ' / 3 seniors voted'; }
  }
  document.querySelectorAll('textarea[placeholder]').forEach((e) => { if (/^Örn:/.test(e.placeholder)) e.placeholder = 'E.g. it was the app’s settings screen, the menu looks different.'; });
}
async function kucult(file) {
  const bmp = await createImageBitmap(file);
  const r = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  let q = 0.8, blob;
  do { blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', q)); q -= 0.15; } while (blob && blob.size > 150000 && q > 0.2);
  return blob;
}
class Page extends Component {
  componentDidUpdate() { itCevir(); }
  componentDidMount() {
    if (super.componentDidMount) super.componentDidMount();
    this._ek = {}; setTimeout(itCevir, 0);
    Erkam.onChange((a) => {
      if (!a.user) { location.replace('giris.html?sonra=itiraz.html'); return; }
      this.setState({ me: a.user }); this.yukle();
    });
    const f = document.getElementById('ek-dosya');
    f.addEventListener('change', async () => {
      const file = f.files && f.files[0]; f.value = ''; const id = this._ekFor;
      if (!file || !id) return;
      try { this._ek[id] = await kucult(file); this.setState({ ekV: Date.now() }); } catch (e) { this.setState({ mesaj: 'Görüntü okunamadı.', hata: true }); }
    });
  }
  async imzala(yollar) {
    const p = yollar.filter(Boolean); const u = {};
    if (p.length) { const r = await Erkam.sb.storage.from('kanitlar').createSignedUrls(p, 3600); (r.data || []).forEach((x) => { if (x.signedUrl) u[x.path] = x.signedUrl; }); }
    return u;
  }
  async yukle() {
    const uid = this.state.me.id;
    try {
      const r = await Erkam.sb.from('proofs').select('id,gun,durum,dosya,karar_at,ai_sonuc,test,tests(apps(ad))').eq('uye', uid).eq('durum', 'red').order('karar_at', { ascending: false });
      const benim = await Erkam.rpc('itirazlarim');
      const oz = await Erkam.rpc('kidemli_ozet');
      let kuyruk = [];
      if (oz.kidemli) kuyruk = await Erkam.rpc('itiraz_kuyrugu');
      const red = (r.data || []).filter((p) => p.karar_at && Date.now() - new Date(p.karar_at) < 72 * 36e5);
      const url = await this.imzala(red.map((p) => p.dosya).concat(kuyruk.map((k) => k.dosya), kuyruk.map((k) => k.ornek)));
      this.setState({ red, benim, oz, kuyruk, url });
    } catch (e) { this.setState({ mesaj: Erkam.msg(e), hata: true }); }
  }
  async gonder(p) {
    const el = document.getElementById('it-' + p.id); const t = ((el && el.value) || '').trim();
    if (t.length < 5) { this.setState({ mesaj: 'Neden haksız olduğunu kısaca yaz (en az 5 harf).', hata: true }); return; }
    this.setState({ mesgul: true, mesaj: '' });
    try {
      let ek = null; const b = this._ek[p.id];
      if (b) { ek = this.state.me.id + '/itiraz/' + p.id + '.webp'; const up = await Erkam.sb.storage.from('kanitlar').upload(ek, b, { contentType: 'image/webp', upsert: true }); if (up.error) throw up.error; }
      await Erkam.rpc('itiraz_et', { p_proof: p.id, p_aciklama: t, p_ek: ek });
      this.setState({ mesgul: false, hata: false, mesaj: 'İtirazın alındı. Kıdemli üyeler 48 saat içinde karar verecek.' }); this.yukle();
    } catch (e) { this.setState({ mesgul: false, hata: true, mesaj: Erkam.msg(e) }); }
  }
  oy(id, hakli) {
    Erkam.rpc('itiraz_oy', { p_itiraz: id, p_hakli: hakli }).then(() => { this.setState({ mesaj: 'Oyun kaydedildi. Teşekkürler!', hata: false }); this.yukle(); })
      .catch((e) => this.setState({ mesaj: Erkam.msg(e), hata: true }));
  }
  renderVals() {
    const v = super.renderVals(), S = this.state, U = S.url || {};
    v.mesaj = S.mesaj || ''; v.mesajSt = S.hata ? 'background:#FEF2F2;color:#991B1B' : 'background:#ECFDF5;color:#065F46'; v.mesgul = !!S.mesgul;
    const red = S.red || [];
    v.redYok = !!S.oz && !red.length;
    v.redler = red.map((p) => ({ img: U[p.dosya] || '', baslik: ((p.tests && p.tests.apps && p.tests.apps.ad) || 'Uygulama') + ' · ' + p.gun + '. gün',
      neden: (p.ai_sonuc && p.ai_sonuc.aciklama) || 'Geliştirici ya da yönetici onaylamadı.', alanId: 'it-' + p.id,
      ekDurum: this._ek && this._ek[p.id] ? 'Yeni görüntü eklendi ✓' : 'İstersen yeni bir ekran görüntüsü de ekleyebilirsin.',
      gonder: () => this.gonder(p), ekle: () => { this._ekFor = p.id; document.getElementById('ek-dosya').click(); } }));
    const DUR = { oylaniyor: ['Oylanıyor', 'background:#FEF3C7;color:#92400E'], yonetici: ['Yöneticide', 'background:#E0E7FF;color:#3730A3'], hakli: ['Haklı bulundun ✓', 'background:#D1FAE5;color:#065F46'], haksiz: ['Ret onaylandı', 'background:#FEE2E2;color:#991B1B'] };
    v.benim = (Array.isArray(S.benim) ? S.benim : []).map((b) => { const d = DUR[b.durum] || [b.durum, ''];
      return { baslik: b.uygulama + ' · ' + b.gun + '. gün', etiket: b.durum === 'oylaniyor' ? b.kalan_saat + ' saat kaldı' : d[0], etiketSt: d[1], oy: b.oy,
        nokta: [0, 1, 2].map((k) => k < b.oy ? 'background:#10B981' : 'background:#E6EBE6') }; });
    const oz = S.oz || {};
    v.kidemli = !!oz.kidemli; v.kidemliDegil = !!S.oz && !oz.kidemli;
    const K = S.kuyruk || [];
    v.kBekleyen = String(K.length); v.kUyum = oz.uyum == null ? '—' : '%' + oz.uyum; v.kGuven = String(oz.guven == null ? '—' : oz.guven);
    v.kuyrukYok = v.kidemli && !K.length;
    v.sekme = [];
    v.itirazlar = K.map((x) => ({ uyg: x.uygulama, gun: x.gun, ret: x.ret || 'belirtilmedi', not: x.aciklama, kalan: x.kalan_saat + ' saat kaldı',
      img: U[x.dosya] || '', ornekImg: U[x.ornek] || Erkam.vitrinUrl(x.ornek) || '',
      hakli: () => this.oy(x.id, true), haksiz: () => this.oy(x.id, false),
      hSt: 'background:#D1FAE5;color:#065F46', rSt: 'background:#fff;color:#991B1B;border:1px solid #F87171' }));
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
