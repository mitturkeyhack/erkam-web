// İmece Telegram bildirim göndericisi: telegram_kuyrugu'ndaki bekleyenleri gönderir (pg_cron her dk, x-cron-anahtar).
// Dil: profiles.dil === 'tr' → Türkçe, değilse İngilizce.
// Güvenlik: Token yalnız TELEGRAM_TOKEN secret'ında; x-cron-anahtar sabit-zamanlı kontrol edilir.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SITE = (Deno.env.get("SITE_URL") ?? "https://erkam-web.vercel.app").replace(/\/+$/, "");

type Lang = "tr" | "en";
type Btn = { text: string; url?: string; callback_data?: string };
type KB = Btn[][];
type V = Record<string, unknown>;

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const T = (l: Lang, tr: string, en: string) => (l === "tr" ? tr : en);

function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function render(
  tur: string,
  v: V,
  p: { puan: number; guven: number },
  l: Lang,
  kazanilan?: number
): { text: string; kb: KB } | null {
  if (tur === "test_basladi_testci") {
    const app = esc(v.uygulama);
    const rol = v.rol === "yedek" ? T(l, "yedek testçi", "spare tester") : T(l, "asıl testçi", "main tester");
    const optIn = typeof v.opt_in === "string" && v.opt_in.startsWith("https://") ? v.opt_in : "";
    const text = T(
      l,
      `🚀 <b>${app} testi yarın başlıyor</b>\n` +
        `15 kişi doldu. Yarından itibaren <b>14 gün</b> boyunca her gün uygulamayı aç, içindeyken ekran görüntüsü al ve yükle.\n\n` +
        `1️⃣ Play’deki test sayfasında “Test kullanıcısı ol” → uygulamayı indir\n` +
        `2️⃣ Her gün bir kanıt (üst üste 3 gün kaçıran testten çıkar)\n\n` +
        `<i>Rolün: ${rol}${v.baslangic ? ` · Başlangıç: ${esc(v.baslangic)}` : ""}</i>`,
      `🚀 <b>The ${app} test starts tomorrow</b>\n` +
        `We reached 15 people. Starting tomorrow, for <b>14 days</b>, open the app daily, take a screenshot inside it and upload it.\n\n` +
        `1️⃣ On the Play test page tap “Become a tester” → install\n` +
        `2️⃣ One proof a day (missing 3 days in a row removes you)\n\n` +
        `<i>Your role: ${rol}${v.baslangic ? ` · Starts: ${esc(v.baslangic)}` : ""}</i>`
    );
    const kb: KB = [];
    if (optIn) kb.push([{ text: T(l, "▶️ Play test sayfası", "▶️ Play test page"), url: optIn }]);
    kb.push([{ text: T(l, "📋 Testlerim", "📋 My tests"), url: `${SITE}/imece.html` }]);
    return { text, kb };
  }

  if (tur === "test_basladi_gelistirici") {
    const app = esc(v.uygulama);
    const text = T(
      l,
      `🚀 <b>${app} için 14 gün yarın başlıyor</b>\n` +
        `15 testçi tamam (12 asıl + 3 yedek).\n\n` +
        `📅 Bitiş: <b>${esc(v.bitis)}</b>\n` +
        `💳 Güncel puanın: <b>${p.puan}</b> (başkalarını test ettikçe her onaylı gün +1)\n` +
        `🔍 Temiz kanıtlar otomatik onaylanır; diğerlerine 24 saat içinde bakabilirsin.\n\n` +
        `<i>Testi yarıda bırakırsan güvenin düşer; testçilerin puanı yine ödenir.</i>`,
      `🚀 <b>14 days start tomorrow for ${app}</b>\n` +
        `15 testers are in (12 main + 3 spare).\n\n` +
        `📅 Ends: <b>${esc(v.bitis)}</b>\n` +
        `💳 Your current points: <b>${p.puan}</b> (+1 per approved day you test others)\n` +
        `🔍 Clean proofs are auto-approved; review the rest within 24 hours.\n\n` +
        `<i>If you abandon the test your trust drops; testers still get their points.</i>`
    );
    return { text, kb: [[{ text: T(l, "📊 Geliştirici paneli", "📊 Developer panel"), url: `${SITE}/gelistirici.html` }]] };
  }

  if (tur === "aksam_hatirlatma") {
    const eksikler = Array.isArray(v.eksikler) ? (v.eksikler as Array<{ uygulama: string; gun: number; kacirilan: number }>) : [];
    if (!eksikler.length) return null;
    const rows = eksikler.map((x) => {
      const warn = x.kacirilan >= 2
        ? T(l, "  🚨 2 gün kaçırdın, son gün!", "  🚨 missed 2 days, last day!")
        : x.kacirilan === 1
        ? T(l, "  ⚠️ dün de kaçırdın", "  ⚠️ missed yesterday too")
        : "";
      return `• <b>${esc(x.uygulama)}</b> · ${T(l, `${x.gun}/14. gün`, `day ${x.gun}/14`)}${warn}`;
    });
    const text = T(
      l,
      `⏰ <b>Bugünün kanıtı eksik</b>\nGün bitmeden 4 saatin var:\n\n${rows.join("\n")}\n\n` +
        `Üst üste 3 gün kaçırırsan testten çıkarsın; kazandığın puan sende kalır.\n🏅 Puanın: <b>${p.puan}</b>`,
      `⏰ <b>Today’s proof is missing</b>\nYou have 4 hours left today (Istanbul time):\n\n${rows.join("\n")}\n\n` +
        `Miss 3 days in a row and you leave the test; you keep earned points.\n🏅 Your points: <b>${p.puan}</b>`
    );
    const kb: KB = eksikler.slice(0, 4).map((x) => [
      { text: T(l, `📸 ${x.uygulama} — Kanıt yükle`, `📸 Upload for ${x.uygulama}`), url: `${SITE}/imece.html` },
    ]);
    kb.push([{ text: T(l, "🔕 Akşam hatırlatmasını kapat", "🔕 Turn off evening reminder"), callback_data: "mute:hatirlatma" }]);
    return { text, kb };
  }

  if (tur === "gelistirici_kanit") {
    const app = esc(v.uygulama);
    const neden = String(v.neden ?? "").trim();
    const sup = v.supheli === true;
    const text = T(
      l,
      `${sup ? "🚩" : "🔍"} <b>${app} · ${esc(v.gun)}. gün · ${esc(v.testci)}</b>\n` +
        (sup ? "Gemini bu kanıtı <b>şüpheli</b> buldu." : "Gemini bu kanıttan <b>emin olamadı</b>.") +
        (neden ? `\n<i>${esc(neden)}</i>` : "") +
        `\n\nBakmazsan 24 saat içinde kendiliğinden onaylanır.`,
      `${sup ? "🚩" : "🔍"} <b>${app} · day ${esc(v.gun)} · ${esc(v.testci)}</b>\n` +
        (sup ? "Gemini flagged this proof as <b>suspicious</b>." : "Gemini <b>wasn’t sure</b> about this proof.") +
        (neden ? `\n<i>${esc(neden)}</i>` : "") +
        `\n\nIf you don’t review it, it’s auto-approved within 24 hours.`
    );
    const kb: KB = [
      [
        { text: T(l, "✅ Onayla", "✅ Approve"), callback_data: `kk:o:${v.proof}` },
        { text: T(l, "❌ Reddet", "❌ Reject"), callback_data: `kk:r:${v.proof}` },
      ],
      [{ text: T(l, "🔕 Bu bildirimleri kapat", "🔕 Mute these alerts"), callback_data: "mute:gelistirici" }],
    ];
    return { text, kb };
  }

  if (tur === "kacirma_uyari") {
    const testler = Array.isArray(v.testler) ? (v.testler as Array<{ uygulama: string; gun: number }>) : [];
    if (!testler.length) return null;
    const rows = testler.map((x) => `• <b>${esc(x.uygulama)}</b> · ${T(l, `${x.gun}/14. gün`, `day ${x.gun}/14`)}`);
    const text = T(
      l,
      `🚨 <b>Bugün kanıt yüklemezsen testten çıkarsın</b>\nÜst üste 2 gün kaçırdın. Bugün de olmazsa yerini bir yedek alır (kazandığın puan sende kalır):\n\n${rows.join("\n")}\n\n📸 Ekran görüntüsünü doğrudan bu sohbete fotoğraf olarak atabilirsin.`,
      `🚨 <b>Upload a proof today or you’ll leave the test</b>\nYou missed 2 days in a row. If you miss today too, a spare takes your place (you keep earned points):\n\n${rows.join("\n")}\n\n📸 You can send the screenshot straight to this chat as a photo.`
    );
    const kb: KB = [
      [{ text: T(l, "📸 Siteden yükle", "📸 Upload on the site"), url: `${SITE}/imece.html` }],
      [{ text: T(l, "🔕 Hatırlatmaları kapat", "🔕 Turn off reminders"), callback_data: "mute:hatirlatma" }],
    ];
    return { text, kb };
  }

  if (tur === "kanit_red") {
    const app = esc(v.uygulama);
    const neden = String(v.neden ?? "").trim();
    const text = T(
      l,
      `❌ <b>${app} · ${esc(v.gun)}. gün kanıtın onaylanmadı</b>\n` +
        (neden ? `Neden: <i>${esc(neden)}</i>\n\n` : "\n") +
        `• Bugün yeni kanıt yükleyerek günü kurtarabilirsin\n` +
        `• Haksız olduğunu düşünüyorsan 72 saat içinde itiraz et (testte en fazla 2); kıdemli üyeler 48 saatte karar verir`,
      `❌ <b>${app} · your day ${esc(v.gun)} proof wasn’t approved</b>\n` +
        (neden ? `Reason: <i>${esc(neden)}</i>\n\n` : "\n") +
        `• Upload a new proof today to save the day\n` +
        `• Think it’s wrong? Appeal within 72 hours (max 2 per test); senior members decide within 48 hours`
    );
    const kb: KB = [
      [
        { text: T(l, "📸 Yeniden yükle", "📸 Upload again"), url: `${SITE}/imece.html` },
        { text: T(l, "⚖️ İtiraz et", "⚖️ Appeal"), url: `${SITE}/itiraz.html` },
      ],
    ];
    return { text, kb };
  }

  if (tur === "kanit_onay") {
    const app = esc(v.uygulama);
    const kaz = kazanilan != null ? ` · ${T(l, `Bu testte ${kazanilan}/14 gün tamam`, `${kazanilan}/14 days done in this test`)}` : "";
    const text = T(
      l,
      `✅ <b>${app} · ${esc(v.gun)}. gün onaylandı</b>  +1 puan\n🏅 Puanın: <b>${p.puan}</b>${kaz} 💪`,
      `✅ <b>${app} · day ${esc(v.gun)} approved</b>  +1 point\n🏅 Your points: <b>${p.puan}</b>${kaz} 💪`
    );
    const kb: KB = [
      [
        { text: T(l, "🏅 Puan durumu", "🏅 Points"), callback_data: "puan" },
        { text: T(l, "🔕 Onayları kapat", "🔕 Mute approvals"), callback_data: "mute:onay" },
      ],
    ];
    return { text, kb };
  }

  if (tur === "kayit_acildi") {
    const text = T(
      l,
      `🎉 <b>Sıran geldi, İmece’ye kaydın açıldı!</b>\n` +
        `Artık teste katılabilir ve kendi uygulamanı ekleyebilirsin.\n\n` +
        `1️⃣ Google Grubuna katıl\n` +
        `2️⃣ Vitrinden bir uygulama seç (15 kişi dolunca test herkes için aynı gün başlar)`,
      `🎉 <b>It’s your turn — your İmece sign-up is open!</b>\n` +
        `You can now join tests and add your own app.\n\n` +
        `1️⃣ Join the Google Group\n` +
        `2️⃣ Pick an app on Explore (the test starts the same day for everyone at 15)`
    );
    const kb: KB = [
      [
        { text: T(l, "🛍 Vitrini gör", "🛍 See Explore"), callback_data: "vitrin" },
        { text: T(l, "🌐 İmece’ye git", "🌐 Go to İmece"), url: `${SITE}/imece.html` },
      ],
    ];
    return { text, kb };
  }

  if (tur === "cikarildin") {
    const app = esc(v.uygulama);
    const text = T(
      l,
      `🚪 <b>${app} testinden çıkarıldın</b>\n` +
        `Üç gün üst üste kanıt yüklenmediği için yerini bir yedek aldı.\n\n` +
        `🏅 Kazandığın: <b>${esc(v.kazanilan)} puan</b> (sende kalır · toplam: ${p.puan})\n` +
        `🛡 Güven: <b>%${p.guven}</b> (-10)`,
      `🚪 <b>You were removed from the ${app} test</b>\n` +
        `No proof for three days in a row, so a spare took your place.\n\n` +
        `🏅 Earned: <b>${esc(v.kazanilan)} points</b> (yours to keep · total: ${p.puan})\n` +
        `🛡 Trust: <b>${p.guven}%</b> (-10)`
    );
    return { text, kb: [[{ text: T(l, "🛍 Yeni test bul", "🛍 Find a new test"), callback_data: "vitrin" }]] };
  }

  if (tur === "yedekten_aktife") {
    const app = esc(v.uygulama);
    const text = T(
      l,
      `⚡ <b>${app} testinde asıl testçi oldun!</b>\n` +
        `Bir testçi ayrıldığı için yedekten aktife geçtin. Bugünden itibaren her gün 1 ekran görüntüsü yükleyip +1 puan kazanabilirsin.`,
      `⚡ <b>You’re now an active tester for ${app}!</b>\n` +
        `A slot opened up and you moved from spare to active. Starting today, upload 1 screenshot daily to earn +1 point each day.`
    );
    return { text, kb: [[{ text: T(l, "📸 Kanıt yükle", "📸 Upload proof"), url: `${SITE}/imece.html` }]] };
  }

  if (tur === "test_bitti") {
    const app = esc(v.uygulama);
    const text = T(
      l,
      `🏁 <b>${app} 14 günü tamamladı</b>\n` +
        `Tebrikler! Google Play üretim başvurusu için kapalı test şartı tamam.\n\n` +
        `👥 Testçi: <b>${esc(v.testci)} kişi · 14 gün</b>\n` +
        `✅ Onaylı gün: <b>${esc(v.onayli)} kanıt</b>\n` +
        `💬 Geri bildirim: <b>${esc(v.geri_bildirim)} yorum</b>\n\n` +
        `<i>Testçilerin e-posta adresleri seninle paylaşılmaz.</i>`,
      `🏁 <b>${app} completed 14 days</b>\n` +
        `Congratulations! The closed-testing requirement for your Play production application is done.\n\n` +
        `👥 Testers: <b>${esc(v.testci)} people · 14 days</b>\n` +
        `✅ Approved days: <b>${esc(v.onayli)} proofs</b>\n` +
        `💬 Feedback: <b>${esc(v.geri_bildirim)} comments</b>\n\n` +
        `<i>Tester email addresses are not shared with you.</i>`
    );
    return { text, kb: [[{ text: T(l, "📄 Başvuru özetini gör", "📄 See application summary"), url: `${SITE}/gelistirici.html` }]] };
  }

  return null;
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ayar } = await sb.from("system_settings").select("cron_anahtar").eq("id", 1).single();
  const hdr = req.headers.get("x-cron-anahtar") ?? "";
  if (!ayar || !timingSafeEqual(hdr, ayar.cron_anahtar)) return new Response("yetkisiz", { status: 401 });

  const token = Deno.env.get("TELEGRAM_TOKEN");
  if (!token) return Response.json({ hata: "TELEGRAM_TOKEN yok" });

  const nowIso = new Date().toISOString();
  const { data: items } = await sb
    .from("telegram_kuyrugu")
    .select("id,uye,tur,veri,deneme")
    .eq("durum", "bekliyor")
    .lte("sonraki_deneme", nowIso)
    .order("id")
    .limit(25);

  if (!items?.length) return Response.json({ gonderilen: 0 });

  let sent = 0;
  for (const row of items) {
    const { data: p } = await sb
      .from("profiles")
      .select("telegram_id,dil,puan,guven,tg_hatirlatma,tg_onay,tg_gelistirici")
      .eq("id", row.uye)
      .maybeSingle();

    if (
      !p?.telegram_id ||
      (row.tur === "aksam_hatirlatma" && p.tg_hatirlatma === false) ||
      (row.tur === "kanit_onay" && p.tg_onay === false) ||
      (row.tur === "kacirma_uyari" && p.tg_hatirlatma === false) ||
      (row.tur === "gelistirici_kanit" && p.tg_gelistirici === false)
    ) {
      await sb.from("telegram_kuyrugu").update({ durum: "atlandi" }).eq("id", row.id);
      continue;
    }

    let kazanilan: number | undefined;
    if (row.tur === "kanit_onay" && row.veri?.test) {
      const { data: tm } = await sb
        .from("test_members")
        .select("kazanilan")
        .eq("test", row.veri.test)
        .eq("uye", row.uye)
        .maybeSingle();
      if (tm) kazanilan = tm.kazanilan;
    }

    // Geliştiriciye kanıt: gönderim anında hâlâ bekliyor mu? (Gemini onaylamış ya da geliştirici siteden karar vermiş olabilir)
    let foto = "";
    if (row.tur === "gelistirici_kanit") {
      const { data: pr } = await sb.from("proofs").select("durum,supheli,dosya,ai_sonuc").eq("id", row.veri?.proof).maybeSingle();
      if (!pr || pr.durum !== "bekliyor") {
        await sb.from("telegram_kuyrugu").update({ durum: "atlandi", hata: "karar verilmiş" }).eq("id", row.id);
        continue;
      }
      row.veri = { ...row.veri, supheli: !!pr.supheli, neden: pr.ai_sonuc?.aciklama ?? row.veri?.neden ?? "" };
      if (pr.dosya) {
        const su = await sb.storage.from("kanitlar").createSignedUrl(pr.dosya, 3600);
        foto = su.data?.signedUrl ?? "";
      }
    }

    const l: Lang = p.dil === "tr" ? "tr" : "en";
    const msg = render(row.tur, row.veri ?? {}, p, l, kazanilan);
    if (!msg) {
      await sb.from("telegram_kuyrugu").update({ durum: "atlandi" }).eq("id", row.id);
      continue;
    }

    try {
      const markup = msg.kb?.length ? { reply_markup: { inline_keyboard: msg.kb } } : {};
      let res = foto
        ? await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: p.telegram_id, photo: foto, caption: msg.text.slice(0, 1000), parse_mode: "HTML", ...markup }),
          })
        : null;
      if (!res || (!res.ok && res.status !== 403 && res.status !== 429)) {
        res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: p.telegram_id, text: msg.text, parse_mode: "HTML", disable_web_page_preview: true, ...markup }),
        });
      }
      const body = await res.json().catch(() => ({ ok: false }));

      if (res.ok && body.ok) {
        await sb
          .from("telegram_kuyrugu")
          .update({ durum: "gonderildi", gonderildi_at: new Date().toISOString() })
          .eq("id", row.id);
        sent++;
      } else if (res.status === 403) {
        // Kullanıcı botu engelledi — bağlantıyı temizle ve kuyruğu atla
        await sb.from("profiles").update({ telegram_id: null, telegram_ad: null, telegram_bagli_at: null }).eq("id", row.uye);
        await sb.from("telegram_kuyrugu").update({ durum: "atlandi", hata: "engellendi" }).eq("id", row.id);
      } else if (res.status === 429) {
        const waitSec = Number(body?.parameters?.retry_after ?? 10) + 2;
        await sb
          .from("telegram_kuyrugu")
          .update({
            sonraki_deneme: new Date(Date.now() + waitSec * 1000).toISOString(),
            hata: `429 retry_after=${waitSec}`,
          })
          .eq("id", row.id);
      } else {
        const d = (row.deneme ?? 0) + 1;
        await sb
          .from("telegram_kuyrugu")
          .update({
            deneme: d,
            durum: d >= 3 ? "hata" : "bekliyor",
            sonraki_deneme: new Date(Date.now() + 60_000).toISOString(),
            hata: String(body?.description ?? res.status).slice(0, 300),
          })
          .eq("id", row.id);
      }
    } catch (err) {
      const d = (row.deneme ?? 0) + 1;
      await sb
        .from("telegram_kuyrugu")
        .update({
          deneme: d,
          durum: d >= 3 ? "hata" : "bekliyor",
          sonraki_deneme: new Date(Date.now() + 60_000).toISOString(),
          hata: String(err).slice(0, 300),
        })
        .eq("id", row.id);
    }
  }

  return Response.json({ gonderilen: sent });
});
