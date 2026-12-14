// Uygulama sahipliği: kullanıcının gizlilik sayfasında (ya da Play açıklamasında) ERKAM-XXXX kodu var mı?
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

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "POST") return json({ hata: "POST gerekli" }, 405, h);

  const auth = req.headers.get("Authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL")!;
  const kullanici = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await kullanici.auth.getUser();
  if (!u?.user) return json({ hata: "Giriş yapmalısın." }, 401, h);

  const { app } = await req.json().catch(() => ({}));
  const yonetici = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: a } = await yonetici.from("apps").select("id,sahip,package_name,gizlilik_link,sahiplik_kodu,sahiplik_onay").eq("id", app).maybeSingle();
  if (!a || a.sahip !== u.user.id) return json({ hata: "Uygulama bulunamadı." }, 404, h);
  if (a.sahiplik_onay) return json({ ok: true }, 200, h);

  const kaynaklar = [a.gizlilik_link, `https://play.google.com/store/apps/details?id=${a.package_name}&hl=tr`].filter(Boolean) as string[];
  for (const k of kaynaklar) {
    const metin = await sayfaOku(k);
    if (metin.includes(a.sahiplik_kodu)) {
      await yonetici.from("apps").update({ sahiplik_onay: true }).eq("id", a.id);
      return json({ ok: true }, 200, h);
    }
  }
  return json({ ok: false, hata: "Kodu bulamadık. Sayfayı kaydettiğinden emin ol, birkaç dakika sonra tekrar dene." }, 200, h);
});
