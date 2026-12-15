// Her sabah 07:00 (İstanbul): 1) onaylanan kanıt, sahiplik ve biten/kapanan testlerin vitrin görsellerini Storage'dan siler (1 GB sınırı için),
// 2) yöneticiye (erkamsocialmedya@gmail.com) günlük özet e-postası atar. pg_cron 'imece-gunluk-rapor' çağırır.
// E-posta için Supabase secret SMTP_PASS (Gmail uygulama şifresi) gerekir; yoksa yalnız temizlik yapar.
import { createClient } from "npm:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const YONETICI = "erkamsocialmedya@gmail.com";
const PANEL = "https://erkam-web.vercel.app/yonetim.html";

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ss } = await db.from("system_settings").select("cron_anahtar").eq("id", 1).single();
  if (!ss || req.headers.get("x-cron-anahtar") !== ss.cron_anahtar) return new Response("yetkisiz", { status: 401 });

  const gun = new Date(Date.now() - 864e5).toISOString();

  // --- Temizlik: onaylanmış kanıtların görüntüsü (özet + saat kalır) ---
  const { data: pr } = await db.from("proofs").select("id,dosya").in("durum", ["onay", "oto_onay"]).not("dosya", "is", null).limit(1000);
  let silinen = 0;
  if (pr && pr.length) {
    const yollar = pr.map((p) => p.dosya as string);
    const r = await db.storage.from("kanitlar").remove(yollar);
    if (!r.error) { await db.from("proofs").update({ dosya: null }).in("id", pr.map((p) => p.id)); silinen += pr.length; }
  }
  // Karara bağlanmış sahiplik görüntüleri
  const { data: ap } = await db.from("apps").select("id,sahiplik_gorsel").eq("sahiplik_bekliyor", false).not("sahiplik_gorsel", "is", null).limit(500);
  if (ap && ap.length) {
    const r = await db.storage.from("kanitlar").remove(ap.map((a) => a.sahiplik_gorsel as string));
    if (!r.error) { await db.from("apps").update({ sahiplik_gorsel: null }).in("id", ap.map((a) => a.id)); silinen += ap.length; }
  }
  // Biten/kapanan testlerin vitrin medyası: 7 gün sonra ornek_gorseller, 30 gün sonra simge
  const { data: vAday } = await db.rpc("vitrin_temizlik_adaylari");
  for (const row of (vAday || []) as { app: string; ornekler: string[] | null; simge: string | null }[]) {
    if (row.ornekler && row.ornekler.length) {
      const r1 = await db.storage.from("vitrin").remove(row.ornekler);
      await db.storage.from("kanitlar").remove(row.ornekler);
      if (!r1.error) {
        await db.from("apps").update({ ornek_gorseller: [] }).eq("id", row.app);
        silinen += row.ornekler.length;
      }
    }
    if (row.simge) {
      const r2 = await db.storage.from("vitrin").remove([row.simge]);
      if (!r2.error) {
        await db.from("apps").update({ simge: null }).eq("id", row.app);
        silinen += 1;
      }
    }
  }

  // Yetim dosyalar: hiçbir kayda bağlı olmayan, 2 günden eski (yarım kalan uygulama ekleme / kanıt yükleme)
  let yetimV = 0, yetimK = 0;
  for (const [kova, rpc] of [["vitrin", "vitrin_yetim_dosyalar"], ["kanitlar", "kanit_yetim_dosyalar"]] as const) {
    const { data: yt } = await db.rpc(rpc);
    const ad = ((yt || []) as { ad: string }[]).map((x) => x.ad).slice(0, 1000);
    if (ad.length) {
      const r = await db.storage.from(kova).remove(ad);
      if (!r.error) { if (kova === "vitrin") yetimV = ad.length; else yetimK = ad.length; }
    }
  }
  silinen += yetimV + yetimK;

  // --- Özet ---
  const say = async (t: string, f: (q: any) => any) => { const { count } = await f(db.from(t).select("*", { count: "exact", head: true })); return count ?? 0; };
  const yeniUye = await say("profiles", (q) => q.gt("created_at", gun));
  const toplamUye = await say("profiles", (q) => q.eq("bekleme", false));
  const sirada = await say("profiles", (q) => q.eq("bekleme", true));
  const kanit = await say("proofs", (q) => q.gt("created_at", gun));
  const bekleyenKanit = await say("proofs", (q) => q.eq("durum", "bekliyor"));
  const supheli = await say("supheler", (q) => q.eq("bakildi", false));
  const sahiplik = await say("apps", (q) => q.eq("sahiplik_bekliyor", true));
  const hata = await say("hata_kayitlari", (q) => q.gt("created_at", gun));
  const { data: depo } = await db.rpc("depo_boyutu");
  const { data: vitrinB } = await db.rpc("vitrin_boyutu");
  const mb = Math.round(((depo as number) || 0) / 1048576);
  const vByte = Number(vitrinB || 0);
  const vTxt = vByte >= 1048576 ? (vByte / 1048576).toFixed(1) + " MB" : Math.round(vByte / 1024) + " KB";

  const satirlar = [
    `Yeni üye (24 saat): ${yeniUye}  ·  Toplam üye: ${toplamUye}  ·  Sırada: ${sirada}`,
    `Yeni kanıt: ${kanit}  ·  Geliştirici onayı bekleyen: ${bekleyenKanit}`,
    `Şüpheli (bakılmamış): ${supheli}  ·  Sahiplik onayı bekleyen: ${sahiplik}`,
    `Site hatası (24 saat): ${hata}`,
    `Depolama: ${mb} MB / 1024 MB (vitrin: ${vTxt})  ·  Bu gece silinen görüntü: ${silinen} (yetim: vitrin ${yetimV}, kanıt ${yetimK})`,
  ];
  const dikkat = supheli + sahiplik + hata > 0;

  const pass = Deno.env.get("SMTP_PASS");
  if (pass) {
    const c = new SMTPClient({ connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: YONETICI, password: pass } } });
    await c.send({
      from: `Erkam <${YONETICI}>`, to: YONETICI,
      subject: (dikkat ? "⚠ " : "") + `Erkam günlük özet — ${new Date().toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}`,
      content: satirlar.join("\n") + `\n\nPanel: ${PANEL}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6">${satirlar.map((s) => `<p style="margin:0 0 6px">${s}</p>`).join("")}
             <p style="margin-top:16px"><a href="${PANEL}">Yönetim paneline git</a></p></div>`,
    });
    await c.close();
  }
  return new Response(JSON.stringify({ ok: true, silinen, depo_mb: mb, vitrin_kb: Math.round(vByte / 1024), yetim_vitrin: yetimV, yetim_kanit: yetimK, eposta: !!pass }), { headers: { "Content-Type": "application/json" } });
});
