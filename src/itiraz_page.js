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
  componentDidMount() {
    if (super.componentDidMount) super.componentDidMount();
    this._ek = {};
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
    v.benim = (S.benim || []).map((b) => { const d = DUR[b.durum] || [b.durum, ''];
      return { baslik: b.uygulama + ' · ' + b.gun + '. gün', etiket: b.durum === 'oylaniyor' ? b.kalan_saat + ' saat kaldı' : d[0], etiketSt: d[1], oy: b.oy,
        nokta: [0, 1, 2].map((k) => k < b.oy ? 'background:#10B981' : 'background:#E6EBE6') }; });
    const oz = S.oz || {};
    v.kidemli = !!oz.kidemli; v.kidemliDegil = !!S.oz && !oz.kidemli;
    const K = S.kuyruk || [];
    v.kBekleyen = String(K.length); v.kUyum = oz.uyum == null ? '—' : '%' + oz.uyum; v.kGuven = String(oz.guven == null ? '—' : oz.guven);
    v.kuyrukYok = v.kidemli && !K.length;
    v.sekme = [];
    v.itirazlar = K.map((x) => ({ uyg: x.uygulama, gun: x.gun, ret: x.ret || 'belirtilmedi', not: x.aciklama, kalan: x.kalan_saat + ' saat kaldı',
      img: U[x.dosya] || '', ornekImg: U[x.ornek] || '',
      hakli: () => this.oy(x.id, true), haksiz: () => this.oy(x.id, false),
      hSt: 'background:#D1FAE5;color:#065F46', rSt: 'background:#fff;color:#991B1B;border:1px solid #F87171' }));
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
