class Page extends Component {
  componentDidMount() {
    if (super.componentDidMount) super.componentDidMount();
    try { const q = new URLSearchParams(location.search).get('sonra'); if (q && /^[a-z]+\.html(#[a-z]+)?$/.test(q)) sessionStorage.setItem('erkam-sonra', q); } catch (e) {}
    if (/[?&]kayit=1/.test(location.search)) this.setState({ kayit: true });
    Erkam.onChange((a) => { if (a.user) { let h = 'hesap.html'; try { h = sessionStorage.getItem('erkam-sonra') || h; sessionStorage.removeItem('erkam-sonra'); } catch (e) {} location.replace(h); } });
  }
  bag(id) {
    const m = ((document.getElementById(id) || {}).value || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { this.setState({ mesaj: 'Geçerli bir e-posta adresi yaz.', hata: true }); return; }
    this.setState({ mesgul: true, mesaj: '' });
    Erkam.magic(m).then(() => this.setState({ mesgul: false, hata: false, mesaj: 'Bağlantı gönderildi. ' + m + ' adresine gelen e-postadaki bağlantıya dokun.' }))
      .catch((e) => this.setState({ mesgul: false, hata: true, mesaj: Erkam.msg(e) }));
  }
  renderVals() {
    const v = super.renderVals(), S = this.state;
    v.google = () => { this.setState({ mesgul: true, mesaj: '' }); Erkam.google().catch((e) => this.setState({ mesgul: false, hata: true, mesaj: Erkam.msg(e) })); };
    v.bag1 = () => this.bag('gm1'); v.bag2 = () => this.bag('gm2');
    v.mesgul = !!S.mesgul; v.mesaj = S.mesaj || '';
    v.mesajSt = S.hata ? 'background:#FEF2F2;color:#991B1B' : 'background:#ECFDF5;color:#065F46';
    return v;
  }
}
ErkamMount(document.getElementById('app'), document.getElementById('tpl').textContent, Page);
