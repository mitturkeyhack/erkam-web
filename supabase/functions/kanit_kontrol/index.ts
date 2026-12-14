// Kanıt ekran görüntüsünü Gemini'ye okutur. DB tetikleyicisi (pg_net) çağırır; x-cron-anahtar gerekir.
// Karar: hepsi tutarsa 'onay' (+1), düzenleme/sahtelik izi varsa 'supheli' (yöneticiye), diğerleri 'belirsiz' (geliştirici / 24 saat).
import { createClient } from "jsr:@supabase/supabase-js@2";

const MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-flash-latest";

function b64(buf: Uint8Array) {
  let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function gemini(img: Blob, istem: string, sema: unknown) {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return null;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ inline_data: { mime_type: img.type || "image/webp", data: b64(new Uint8Array(await img.arrayBuffer())) } }, { text: istem }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: sema },
    }),
  });
  if (!r.ok) { console.log("gemini", r.status, (await r.text()).slice(0, 300)); return null; }
  const d = await r.json();
  try { return JSON.parse(d.candidates?.[0]?.content?.parts?.[0]?.text ?? ""); } catch { return null; }
}

const SEMA = {
  type: "object",
  properties: {
    telefon_ekrani: { type: "boolean", description: "Gerçek bir Android telefon ekran görüntüsü mü (durum çubuğu, sistem arayüzü)?" },
    uygulama_gorunuyor: { type: "boolean", description: "Ekranda adı verilen uygulamanın kendisi açık mı (uygulama içi ekran)?" },
    okunan_tarih: { type: "string", description: "Ekranda görünen tarih YYYY-MM-DD, yoksa boş" },
    okunan_saat: { type: "string", description: "Durum çubuğundaki saat HH:MM, yoksa boş" },
    duzenleme_izi: { type: "boolean", description: "Kırpma/yapıştırma/düzenleme, başka ekranın fotoğrafı veya üretilmiş görsel izi var mı?" },
    aciklama: { type: "string", description: "Kısa Türkçe gerekçe" },
  },
  required: ["telefon_ekrani", "uygulama_gorunuyor", "okunan_tarih", "okunan_saat", "duzenleme_izi", "aciklama"],
};

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ayar } = await sb.from("system_settings").select("cron_anahtar").eq("id", 1).single();
  if (!ayar || req.headers.get("x-cron-anahtar") !== ayar.cron_anahtar) return new Response("yetkisiz", { status: 401 });

  const { proof } = await req.json().catch(() => ({}));
  const { data: b } = await sb.rpc("kanit_bilgi", { p_proof: proof }).maybeSingle();
  if (!b || b.durum !== "bekliyor" || !b.dosya) return Response.json({ atlandi: true });
  const dl = await sb.storage.from("kanitlar").download(b.dosya);
  if (!dl.data) return Response.json({ hata: "dosya yok" });

  const istem = `Bu, bir Android kapalı test topluluğunda testçinin yüklediği günlük kanıt ekran görüntüsü.
Test edilen uygulama: "${b.uygulama}" (paket: ${b.paket}). Beklenen gün: ${b.gun_tarihi} (Türkiye saati).
Görüntüyü dikkatle incele ve şemaya göre cevap ver. Emin değilsen uygulama_gorunuyor=false de.`;
  const s = await gemini(dl.data, istem, SEMA);
  if (!s) return Response.json({ belirsiz: "gemini yok" }); // kota/anahtar sorunu: eski akış (geliştirici / 24 saat)

  const tarihUyar = !s.okunan_tarih || s.okunan_tarih === b.gun_tarihi;
  let karar = "belirsiz";
  if (s.duzenleme_izi || !s.telefon_ekrani || (s.okunan_tarih && s.okunan_tarih !== b.gun_tarihi)) karar = "supheli";
  else if (s.uygulama_gorunuyor && tarihUyar) {
    // Tarih ekranda yoksa yükleme günü test gününe eşit olmalı
    const yGun = new Date(new Date(b.yuklenme).toLocaleString("en-US", { timeZone: "Europe/Istanbul" }));
    const yStr = `${yGun.getFullYear()}-${String(yGun.getMonth() + 1).padStart(2, "0")}-${String(yGun.getDate()).padStart(2, "0")}`;
    if (s.okunan_tarih || yStr === b.gun_tarihi) karar = "onay";
  }
  await sb.rpc("kanit_ai_karar", { p_proof: proof, p_karar: karar, p_sonuc: { ...s, model: MODEL } });
  return Response.json({ karar, s });
});
