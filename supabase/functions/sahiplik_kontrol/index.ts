// Uygulama sahipliği — 3 yol:
//  sayfa : gizlilik sayfasında ERKAM-XXXX kodu var mı?
//  play  : geliştirici Play Console'a robot hizmet hesabımızı (salt okunur) ekledi mi? (Play Developer Reporting API apps:search)
//  gorsel: yüklenen ekran görüntüsünde kod + paket adı okunuyor mu? (Gemini okur). Okunamazsa yönetici kuyruğunda bekler.
// play: GOOGLE_SA_JSON; gorsel: GEMINI_API_KEY (yoksa kuyruğa düşer).
import { createClient } from "npm:@supabase/supabase-js@2";

const IZINLI = ["https://erkam-web.vercel.app", "https://erkam-web-git-faz1-mitturkeyhack.vercel.app"];
function cors(origin: string | null) {
  const o = origin && IZINLI.includes(origin) ? origin : IZINLI[0];
  return { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Vary": "Origin" };
}
const json = (b: unknown, s: number, h: Record<string, string>) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...h, "Content-Type": "application/json" } });

async function sayfaOku(url: string): Promise<string> {
  const u = new URL(url);
  if (u.protocol !== "https:" || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) return "";
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(u, { signal: ac.signal, redirect: "follow", headers: { "User-Agent": "ErkamImece/1.0" } });
    if (!r.ok) return "";
    return (await r.text()).slice(0, 2_000_000);
  } catch { return ""; } finally { clearTimeout(t); }
}

// --- Google hizmet hesabı erişim anahtarı (RS256 JWT) ---
const b64u = (b: ArrayBuffer | Uint8Array | string) => {
  const s = typeof b === "string" ? b : String.fromCharCode(...new Uint8Array(b as ArrayBuffer));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function googleToken(scope: string): Promise<string | null> {
  const raw = Deno.env.get("GOOGLE_SA_JSON");
  if (!raw) return null;
  const sa = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64u(JSON.stringify({ iss: sa.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + body));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + body + "." + b64u(sig) }),
  });
  if (!r.ok) return null;
  return (await r.json()).access_token ?? null;
}

async function playdaVarMi(pkg: string): Promise<boolean | null> {
  const tok = await googleToken("https://www.googleapis.com/auth/playdeveloperreporting");
  if (!tok) return null;
  let page = "";
  for (let i = 0; i < 20; i++) {
    const u = new URL("https://playdeveloperreporting.googleapis.com/v1beta1/apps:search");
    u.searchParams.set("pageSize", "1000");
    if (page) u.searchParams.set("pageToken", page);
    const r = await fetch(u, { headers: { Authorization: "Bearer " + tok } });
    if (!r.ok) return false;
    const d = await r.json();
    if ((d.apps ?? []).some((a: { packageName?: string }) => a.packageName === pkg)) return true;
    if (!d.nextPageToken) return false;
    page = d.nextPageToken;
  }
  return false;
}

// Ekran görüntüsündeki yazıyı Gemini okur (secret GEMINI_API_KEY). Yoksa null → yönetici kuyruğu.
async function gorselOku(blob: Blob): Promise<string | null> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return null;
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-flash-latest";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: blob.type || "image/webp", data: btoa(s) } },
      { text: "Bu ekran görüntüsündeki tüm yazıları olduğu gibi yaz. Başka hiçbir şey ekleme." }] }],
      generationConfig: { temperature: 0 } }),
  });
  if (!r.ok) { console.log("gemini", r.status); return null; }
  const d = await r.json();
  return d.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "POST") return json({ hata: "POST gerekli" }, 405, h);

  const auth = req.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const kullanici = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await kullanici.auth.getUser();
  if (!u?.user) return json({ hata: "Giriş yapmalısın." }, 401, h);

  const { app, yontem = "sayfa" } = await req.json().catch(() => ({}));
  const yonetici = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: a } = await yonetici.from("apps")
    .select("id,sahip,package_name,gizlilik_link,sahiplik_kodu,sahiplik_onay,sahiplik_gorsel").eq("id", app).maybeSingle();
  if (!a || a.sahip !== u.user.id) return json({ hata: "Uygulama bulunamadı." }, 404, h);
  if (a.sahiplik_onay) return json({ ok: true }, 200, h);

  const onayla = async (y: string, okunan?: unknown) => {
    await yonetici.from("apps").update({ sahiplik_onay: true, sahiplik_bekliyor: false, sahiplik_yontem: y, sahiplik_okunan: okunan ?? null }).eq("id", a.id);
    return json({ ok: true }, 200, h);
  };

  if (yontem === "sayfa") {
    if (!a.gizlilik_link) return json({ ok: false, hata: "Gizlilik sayfası bağlantısı girmedin. 2. adıma dönüp ekleyebilirsin." }, 200, h);
    const metin = await sayfaOku(a.gizlilik_link);
    if (metin.includes(a.sahiplik_kodu)) return await onayla("sayfa");
    return json({ ok: false, hata: "Kodu bulamadık. Sayfayı kaydettiğinden emin ol, birkaç dakika sonra tekrar dene." }, 200, h);
  }

  if (yontem === "play") {
    const v = await playdaVarMi(a.package_name);
    if (v === null) return json({ ok: false, hata: "Bu yol birkaç gün içinde açılacak. Şimdilik diğer iki yoldan birini kullan." }, 200, h);
    if (v) return await onayla("play");
    return json({ ok: false, hata: "Uygulamayı henüz göremiyoruz. Davet birkaç dakikada ulaşır; biraz sonra tekrar dene." }, 200, h);
  }

  if (yontem === "gorsel") {
    if (!a.sahiplik_gorsel) return json({ ok: false, hata: "Önce ekran görüntüsünü yükle." }, 200, h);
    const dl = await yonetici.storage.from("kanitlar").download(a.sahiplik_gorsel);
    const metin = dl.data ? await gorselOku(dl.data) : null;
    if (metin !== null) {
      const duz = metin.replace(/\s+/g, "");
      const okunan = { kod: duz.toUpperCase().includes(a.sahiplik_kodu), paket: duz.includes(a.package_name) };
      if (okunan.kod && okunan.paket) return await onayla("gorsel", okunan);
      await yonetici.from("apps").update({ sahiplik_okunan: okunan }).eq("id", a.id);
    }
    return json({ ok: false, bekliyor: true }, 200, h);
  }
  return json({ hata: "Geçersiz yöntem." }, 400, h);
});
