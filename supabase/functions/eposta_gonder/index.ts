// İmece e-postaları: eposta_kuyrugu'ndaki bekleyenleri Gmail SMTP ile gönderir (pg_cron 2 dk, x-cron-anahtar).
// Şablonlar: design/ImeceEpostalar.dc.html (onaylı). Dil: profiles.dil === 'tr' → Türkçe, değilse İngilizce.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const GONDEREN = "erkamsocialmedya@gmail.com";
const SITE = Deno.env.get("SITE_URL") ?? "https://erkam-web.vercel.app";
type V = Record<string, unknown>;
type Row = [string, string, string, string, string];
type T = { subj: [string, string]; body: [string, string]; rows: Row[]; btn: [string, string]; url: string; note?: [string, string] };

const S: Record<string, (v: V) => T> = {
  hos_geldin: (v) => ({
    subj: [`Erkam İmece’ye hoş geldin, ${v.ad || ""}`.trim(), `Welcome to Erkam İmece, ${v.ad || ""}`.trim()],
    body: ["Hesabın açıldı, artık içeridesin. İlk iş İmece Google Grubuna katıl; sonra vitrinden test edeceğin uygulamayı seç ya da kendi uygulamanı ekle.",
      "Your account is open and you’re in. First join the İmece Google Group, then pick an app to test from Explore or add your own."],
    rows: [["1", "Google Grubuna katıl", "Join the Google Group", "erkam-imece@googlegroups.com", "erkam-imece@googlegroups.com"],
      ["2", "Vitrinden bir uygulama seç", "Pick an app from Explore", "15 kişi dolunca test herkes için aynı gün başlar", "The test starts the same day for everyone at 15 people"]],
    btn: ["İmece’ye git", "Go to İmece"], url: "/imece.html" }),
  vitrinde: (v) => ({
    subj: [`${v.uygulama} vitrine çıktı`, `${v.uygulama} is live on Explore`],
    body: ["Sahipliğin doğrulandı. Şimdi testçiler kayıt oluyor; 15 kişi dolunca 14 günlük test herkes için aynı gün başlar.",
      "Your ownership is verified. Testers are signing up now; when 15 join, the 14-day test starts the same day for everyone."],
    rows: [["·", "Kayıt durumu", "Sign-ups", `${v.n ?? 0} / 15`, `${v.n ?? 0} / 15`],
      ["·", "Beklerken", "While you wait", "Başkalarının uygulamasını test et, puan biriktir", "Test other people’s apps and earn points"]],
    btn: ["Uygulamamı gör", "See my app"], url: "/imece.html" }),
  test_basladi_testci: (v) => ({
    subj: [`${v.uygulama} testi yarın başlıyor`, `${v.uygulama} test starts tomorrow`],
    body: ["15 kişi doldu. Yarından itibaren 14 gün boyunca her gün uygulamayı aç, içindeyken ekran görüntüsü al ve yükle.",
      "We reached 15 people. Starting tomorrow, for 14 days, open the app every day, take a screenshot inside it and upload it."],
    rows: [["1", "Play’deki test sayfasında “Test kullanıcısı ol”", "On the Play test page, tap “Become a tester”", "Uygulamayı indir", "Install the app"],
      ["2", "Her gün bir kanıt", "One proof a day", "Üç gün üst üste kaçıran testten çıkar", "Missing three days in a row removes you"]],
    btn: ["Testlerime git", "Go to my tests"], url: "/imece.html" }),
  test_basladi_gelistirici: (v) => ({
    subj: [`${v.uygulama} için 14 gün yarın başlıyor`, `14 days start tomorrow for ${v.uygulama}`],
    body: ["15 testçi tamam. İlk uygulaman puansız açıldı; bakiyen şimdi -225. Başkalarını test ettikçe her onaylı gün +1 ile kapanır.",
      "15 testers are in. Your first app opened without points; your balance is now -225. Each approved day you test others adds +1."],
    rows: [["·", "Bitiş", "Ends", String(v.bitis ?? ""), String(v.bitis ?? "")],
      ["·", "Kanıtlar", "Proofs", "Temiz olanlar otomatik onaylanır; diğerlerine 24 saat içinde bakabilirsin", "Clean ones are approved automatically; you can review the rest within 24 hours"]],
    btn: ["Testimi izle", "Follow my test"], url: "/gelistirici.html",
    note: ["Testi yarıda bırakırsan güvenin düşer ve yeni test açamazsın; testçilerin puanı yine ödenir.", "If you abandon the test, your trust drops and you can’t open new tests; your testers still get their points."] }),
  kanit_red: (v) => ({
    subj: [`${v.uygulama} · ${v.gun}. gün kanıtın onaylanmadı`, `${v.uygulama} · your day ${v.gun} proof wasn’t approved`],
    body: [`Yüklediğin görüntü kontrolden geçemedi${v.neden ? ` (${v.neden})` : ""}. Haksız olduğunu düşünüyorsan itiraz edebilirsin; kıdemli üyeler 48 saat içinde karar verir.`,
      "Your screenshot didn’t pass the check. If you think that’s wrong you can appeal; senior members decide within 48 hours."],
    rows: [["·", "Gün hakkın", "Your day", "Bugün yeni kanıt yükleyerek günü kurtarabilirsin", "Upload a new proof today to save the day"],
      ["·", "İtiraz", "Appeal", "72 saat içinde, testte en fazla 2 kez", "Within 72 hours, at most twice per test"]],
    btn: ["İtiraz et", "Appeal"], url: "/itiraz.html" }),
  test_bitti: (v) => ({
    subj: [`${v.uygulama} 14 günü tamamladı`, `${v.uygulama} completed 14 days`],
    body: ["Tebrikler. Google Play’e üretim başvurusu için gereken kapalı test şartı tamamlandı. Başvuru formunda kullanabileceğin özet aşağıda.",
      "Congratulations. The closed-testing requirement for your Google Play production application is complete. Below is a summary you can use in the form."],
    rows: [["·", "Testçi", "Testers", `${v.testci} kişi · 14 gün`, `${v.testci} people · 14 days`],
      ["·", "Onaylı gün", "Approved days", `${v.onayli} kanıt`, `${v.onayli} proofs`],
      ["·", "Geri bildirim", "Feedback", `${v.geri_bildirim} yorum`, `${v.geri_bildirim} comments`]],
    btn: ["Başvuru özetini gör", "See application summary"], url: "/gelistirici.html",
    note: ["Testçilerin e-posta adresleri seninle paylaşılmaz.", "Tester email addresses are not shared with you."] }),
  cikarildin: (v) => ({
    subj: [`${v.uygulama} testinden çıkarıldın`, `You were removed from the ${v.uygulama} test`],
    body: ["Üç gün üst üste kanıt yüklenmediği için testten çıktın; yerini bir yedek aldı. Kazandığın puanlar sende kalır, güvenin 10 düştü.",
      "No proof was uploaded for three days in a row, so you left the test and a spare took your place. You keep the points you earned; your trust dropped by 10."],
    rows: [["·", "Kazandığın", "Earned", `${v.kazanilan} puan (sende kalır)`, `${v.kazanilan} points (yours to keep)`],
      ["·", "Güven", "Trust", `%${v.guven}`, `${v.guven}%`]],
    btn: ["Yeni test bul", "Find a new test"], url: "/imece.html" }),
};
const FOOT = ["Bu e-posta İmece hesabınla ilgili olduğu için gönderildi. Hatırlatmaları Hesabım › Ayarlar’dan kapatabilirsin.",
  "You’re getting this because of your İmece account. You can turn off reminders in My account › Settings."];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
function html(t: T, l: 0 | 1) {
  const f = "font-family:'Bricolage Grotesque',Helvetica,Arial,sans-serif";
  const rows = t.rows.map((r) => `<tr><td style="padding:6px 0"><table role="presentation" width="100%" style="border-collapse:separate;background:#F2F4F1;border-radius:14px"><tr>
<td width="46" style="padding:14px 0 14px 16px;vertical-align:middle"><div style="width:30px;height:30px;border-radius:15px;background:#0A1220;color:#F2F4F1;text-align:center;line-height:30px;${f};font-size:14px;font-weight:700">${esc(r[0])}</div></td>
<td style="padding:14px 16px 14px 0"><div style="${f};font-size:16px;font-weight:600;color:#0A1220">${esc(r[1 + l])}</div><div style="font-size:14px;color:#55606b;margin-top:2px">${esc(r[3 + l])}</div></td></tr></table></td></tr>`).join("");
  const note = t.note ? `<div style="margin-top:16px;padding:14px 16px;border-radius:14px;background:#FBF3DD;color:#5C3F00;font-size:15px;line-height:1.5">${esc(t.note[l])}</div>` : "";
  return `<!doctype html><html lang="${l ? "en" : "tr"}"><body style="margin:0;padding:24px 12px;background:#E9ECE8;font-family:Georgia,'Source Serif 4',serif;color:#0A1220">
<table role="presentation" width="100%" style="max-width:600px;margin:0 auto;border-collapse:collapse;background:#FFFFFF;border-radius:18px;overflow:hidden">
<tr><td style="padding:20px 28px;background:#0A1220;${f}"><span style="font-size:22px;font-weight:700;color:#F2F4F1">erkam</span><span style="font-size:22px;font-weight:300;color:#E9B949"> imece</span></td></tr>
<tr><td style="padding:28px"><h1 style="margin:0;${f};font-size:26px;font-weight:600;line-height:1.15">${esc(t.subj[l])}</h1>
<p style="margin:10px 0 0;font-size:16px;line-height:1.55;color:#3b4652">${esc(t.body[l])}</p>
<table role="presentation" width="100%" style="margin-top:14px;border-collapse:collapse">${rows}</table>${note}
<a href="${SITE}${t.url}" style="margin-top:20px;display:inline-block;padding:13px 22px;border-radius:999px;background:#0A1220;color:#F2F4F1;${f};font-size:15px;font-weight:600;text-decoration:none">${esc(t.btn[l])}</a></td></tr>
<tr><td style="padding:16px 28px 20px;border-top:1px solid #e3e6e2;font-size:13px;line-height:1.6;color:#6b7580">${esc(FOOT[l])}</td></tr></table></body></html>`;
}
function duz(t: T, l: 0 | 1) {
  return [t.subj[l], "", t.body[l], "", ...t.rows.map((r) => `• ${r[1 + l]}: ${r[3 + l]}`), ...(t.note ? ["", t.note[l]] : []), "", `${t.btn[l]}: ${SITE}${t.url}`, "", FOOT[l]].join("\n");
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ayar } = await sb.from("system_settings").select("cron_anahtar").eq("id", 1).single();
  if (!ayar || req.headers.get("x-cron-anahtar") !== ayar.cron_anahtar) return new Response("yetkisiz", { status: 401 });
  const pass = Deno.env.get("SMTP_PASS");
  if (!pass) return Response.json({ hata: "SMTP_PASS yok" });

  const { data: is } = await sb.from("eposta_kuyrugu").select("id,uye,tur,veri,deneme").eq("durum", "bekliyor").lt("created_at", new Date(Date.now() - 60_000).toISOString()).order("id").limit(25); // 1 dk bekle: ilk girişte dil profile yazılsın
  if (!is?.length) return Response.json({ gonderilen: 0 });
  const c = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: GONDEREN, password: pass } } });
  let n = 0;
  for (const e of is) {
    const sab = S[e.tur];
    const { data: p } = await sb.from("profiles").select("dil,hatirlatma").eq("id", e.uye).maybeSingle();
    const { data: u } = await sb.auth.admin.getUserById(e.uye);
    const to = u?.user?.email;
    if (!sab || !to || to.endsWith(".invalid") || (p?.hatirlatma === false && e.tur !== "hos_geldin")) {
      await sb.from("eposta_kuyrugu").update({ durum: "atlandi" }).eq("id", e.id); continue;
    }
    const l: 0 | 1 = (p?.dil ?? "en") === "tr" ? 0 : 1;
    const t = sab(e.veri ?? {});
    try {
      await c.send({ from: `Erkam İmece <${GONDEREN}>`, to, subject: t.subj[l], content: duz(t, l), html: html(t, l) });
      await sb.from("eposta_kuyrugu").update({ durum: "gonderildi", gonderildi_at: new Date().toISOString() }).eq("id", e.id); n++;
    } catch (err) {
      const d = (e.deneme ?? 0) + 1;
      await sb.from("eposta_kuyrugu").update({ deneme: d, durum: d >= 3 ? "hata" : "bekliyor", hata: String(err).slice(0, 300) }).eq("id", e.id);
    }
  }
  await c.close();
  return Response.json({ gonderilen: n });
});
