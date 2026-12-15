// Kanıt ekran görüntüsünü Gemini'ye okutur; geliştiricinin örnek ekranlarıyla karşılaştırır.
// DB tetikleyicisi (pg_net) çağırır; x-cron-anahtar gerekir. {deneme:true} anahtarı dener.
// Karar: hepsi tutarsa 'onay' (+1), düzenleme/sahtelik/yanlış tarih/başka uygulama → 'supheli' (yöneticiye), diğerleri 'belirsiz' (geliştirici / 24 saat).
import { createClient } from "jsr:@supabase/supabase-js@2";

const MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-flash-latest";
const URL_G = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

function b64(buf: Uint8Array) {
  let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}
const resim = async (b: Blob) => ({ inline_data: { mime_type: b.type || "image/webp", data: b64(new Uint8Array(await b.arrayBuffer())) } });

const SEMA = {
  type: "object",
  properties: {
    telefon_ekrani: { type: "boolean", description: "KANIT gerçek bir Android telefon ekran görüntüsü mü (durum çubuğu, sistem arayüzü)?" },
    uygulama_gorunuyor: { type: "boolean", description: "KANIT'ta adı verilen uygulamanın kendisi açık mı (uygulama içi ekran)?" },
    orneklerle_uyumlu: { type: "string", enum: ["evet", "hayir", "ornek_yok"], description: "KANIT, ÖRNEK ekranlarla aynı uygulamaya mı ait (renk, logo, arayüz düzeni)?" },
    okunan_tarih: { type: "string", description: "KANIT'ta görünen tarih YYYY-MM-DD, yoksa boş" },
    okunan_saat: { type: "string", description: "KANIT durum çubuğundaki saat HH:MM, yoksa boş" },
    duzenleme_izi: { type: "boolean", description: "KANIT'ta kırpma/yapıştırma/düzenleme, başka ekranın fotoğrafı veya üretilmiş görsel izi var mı?" },
    aciklama: { type: "string", description: "Kısa Türkçe gerekçe" },
  },
  required: ["telefon_ekrani", "uygulama_gorunuyor", "orneklerle_uyumlu", "okunan_tarih", "okunan_saat", "duzenleme_izi", "aciklama"],
};

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ayar } = await sb.from("system_settings").select("cron_anahtar").eq("id", 1).single();
  if (!ayar || req.headers.get("x-cron-anahtar") !== ayar.cron_anahtar) return new Response("yetkisiz", { status: 401 });
  const key = Deno.env.get("GEMINI_API_KEY");

  const { proof, deneme } = await req.json().catch(() => ({}));
  if (deneme) {
    const r = await fetch(URL_G, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key ?? "" }, body: JSON.stringify({ contents: [{ parts: [{ text: "Sadece 'tamam' yaz." }] }] }) });
    return Response.json({ anahtar: !!key, durum: r.status });
  }
  if (!key) return Response.json({ belirsiz: "anahtar yok" });
  const { data: b } = await sb.rpc("kanit_bilgi", { p_proof: proof }).maybeSingle();
  if (!b || b.durum !== "bekliyor" || !b.dosya) return Response.json({ atlandi: true });
  const dl = await sb.storage.from("kanitlar").download(b.dosya);
  if (!dl.data) return Response.json({ hata: "dosya yok" });

  const parts: unknown[] = [{ text: "KANIT:" }, await resim(dl.data)];
  let nOrnek = 0;
  for (const yol of (b.ornekler ?? []).slice(0, 3)) {
    let o = await sb.storage.from("vitrin").download(yol);
    if (!o.data) o = await sb.storage.from("kanitlar").download(yol);
    if (o.data) { parts.push({ text: `ÖRNEK ${++nOrnek} (geliştiricinin yüklediği uygulama içi ekran):` }, await resim(o.data)); }
  }
  parts.push({ text: `Bu, bir Android kapalı test topluluğunda testçinin yüklediği günlük KANIT ekran görüntüsü.
Test edilen uygulama: "${b.uygulama}" (paket: ${b.paket}). Beklenen gün: ${b.gun_tarihi} (Türkiye saati).
${nOrnek ? "ÖRNEK görseller aynı uygulamanın geliştirici tarafından verilen ekranları; KANIT'ın aynı uygulamaya ait olup olmadığını onlarla karşılaştır (ekran birebir aynı olmak zorunda değil, uygulama aynı olmalı)." : "Örnek görsel yok, orneklerle_uyumlu=ornek_yok de."}
Şemaya göre cevap ver. Emin değilsen uygulama_gorunuyor=false de.` });

  const istek = JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: SEMA } });
  let r: Response | null = null, kullanilan = MODEL;
  // Yoğunlukta (503/429/500) yedek modele geç
  for (const m of [MODEL, "gemini-flash-lite-latest", "gemini-2.5-flash"]) {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: istek });
    kullanilan = m;
    if (r.ok || ![429, 500, 503].includes(r.status)) break;
    console.log("gemini", m, r.status);
  }
  r = r!;
  if (!r.ok) { console.log("gemini", r.status, (await r.text()).slice(0, 300)); return Response.json({ belirsiz: "gemini " + r.status }); }
  const d = await r.json();
  let s;
  try { s = JSON.parse((d.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? "").join("")); }
  catch { return Response.json({ belirsiz: "okunamadı" }); }

  let karar = "belirsiz";
  if (s.duzenleme_izi || !s.telefon_ekrani || s.orneklerle_uyumlu === "hayir" || (s.okunan_tarih && s.okunan_tarih !== b.gun_tarihi)) karar = "supheli";
  else if (s.uygulama_gorunuyor && s.orneklerle_uyumlu !== "hayir") {
    const yGun = new Date(new Date(b.yuklenme).toLocaleString("en-US", { timeZone: "Europe/Istanbul" }));
    const yStr = `${yGun.getFullYear()}-${String(yGun.getMonth() + 1).padStart(2, "0")}-${String(yGun.getDate()).padStart(2, "0")}`;
    if (s.okunan_tarih || yStr === b.gun_tarihi) karar = "onay";
  }
  await sb.rpc("kanit_ai_karar", { p_proof: proof, p_karar: karar, p_sonuc: { ...s, ornek: nOrnek, model: kullanilan } });
  return Response.json({ karar, s });
});
