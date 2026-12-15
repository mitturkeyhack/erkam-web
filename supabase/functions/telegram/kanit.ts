// Telegram'dan gelen fotoğrafı kanıt olarak işler: indir → küçült (JPEG ≤ ~290 KB) → sha256 + 8x8 ortalama özeti → Storage kanitlar/<uid>/<test>/ → tg_kanit_gonder.
// Sitedeki kanıt yüklemeyle aynı kurallar (bkz. kanit_gonder); Gemini kontrolü proofs tetikleyicisiyle aynı şekilde çalışır.
import { Image, decode } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

type Lang = "tr" | "en";
const T = (l: Lang, tr: string, en: string) => (l === "tr" ? tr : en);

async function sha256Hex(b: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", b as unknown as ArrayBuffer);
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function ortalamaOzet(img: Image): string {
  const k = img.clone().resize(8, 8);
  const gr: number[] = [];
  for (let y = 1; y <= 8; y++) for (let x = 1; x <= 8; x++) {
    const [r, g, b] = Image.colorToRGBA(k.getPixelAt(x, y));
    gr.push(r * 0.299 + g * 0.587 + b * 0.114);
  }
  const ort = gr.reduce((a, b) => a + b, 0) / 64;
  let bits = "";
  gr.forEach((v) => { bits += v > ort ? "1" : "0"; });
  return BigInt("0b" + bits).toString(16).padStart(16, "0");
}

export async function telegramDosya(token: string, fileId: string): Promise<Uint8Array | null> {
  const r = await fetch(`https://api.telegram.org/bot${token}/getFile`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file_id: fileId }),
  }).then((x) => x.json()).catch(() => null);
  const path = r?.result?.file_path;
  if (!path || (r.result.file_size ?? 0) > 20_000_000) return null;
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${path}`);
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}

export async function hazirla(bytes: Uint8Array): Promise<{ jpg: Uint8Array; sha: string; phash: string } | null> {
  let img: Image;
  try { img = (await decode(bytes)) as Image; } catch { return null; }
  if (!img || !img.width || !img.height || img.width < 200 || img.height < 200) return null;
  const phash = ortalamaOzet(img);
  const enUzun = Math.max(img.width, img.height);
  if (enUzun > 1280) {
    const o = 1280 / enUzun;
    img = img.resize(Math.round(img.width * o), Math.round(img.height * o));
  }
  let q = 78, jpg = await img.encodeJPEG(q);
  while (jpg.length > 290_000 && q > 35) { q -= 12; jpg = await img.encodeJPEG(q); }
  if (jpg.length > 300_000) { img = img.resize(Math.round(img.width * 0.7), Math.round(img.height * 0.7)); jpg = await img.encodeJPEG(60); }
  return { jpg, sha: await sha256Hex(jpg), phash };
}

const HATA: Record<string, [string, string]> = {
  zaten_var: ["Bu testin bugünkü kanıtı zaten gönderilmiş.", "Today’s proof for this test was already sent."],
  ayni_gorsel: ["Bu görüntü daha önce gönderilmiş. Uygulamanın içinden yeni bir ekran görüntüsü al.", "This image was sent before. Take a new screenshot inside the app."],
  aktif_degil: ["Bu testte aktif testçi değilsin.", "You’re not an active tester in this test."],
  test_kapali: ["Bu test şu an kanıt kabul etmiyor.", "This test isn’t accepting proofs right now."],
  gun_degil: ["Bugün bu test için kanıt günü değil.", "Today isn’t a proof day for this test."],
  bakim: ["Site kısa bir bakımda. Birazdan tekrar dene.", "Short maintenance. Try again soon."],
};

export function hataMetni(e: unknown, l: Lang): string {
  const m = String((e as { message?: string })?.message ?? e ?? "");
  for (const k of Object.keys(HATA)) if (m.includes(k)) return T(l, HATA[k][0], HATA[k][1]);
  if (/bakım|bakim/i.test(m)) return T(l, HATA.bakim[0], HATA.bakim[1]);
  return T(l, "Kanıt kaydedilemedi. Birazdan tekrar dene ya da siteden yükle.", "Couldn’t save the proof. Try again soon or upload on the site.");
}

// deno-lint-ignore no-explicit-any
export async function kanitKaydet(sb: any, token: string, tgId: number, uye: string, test: string, fileId: string, cevap: string | null, zaman: Date, l: Lang): Promise<{ ok: boolean; mesaj: string }> {
  const ham = await telegramDosya(token, fileId);
  if (!ham) return { ok: false, mesaj: T(l, "Fotoğrafı indiremedim. Tekrar gönderir misin?", "Couldn’t download the photo. Could you send it again?") };
  const h = await hazirla(ham);
  if (!h) return { ok: false, mesaj: T(l, "Bu bir ekran görüntüsüne benzemiyor ya da çok küçük. Uygulamanın içindeyken ekran görüntüsü al ve fotoğraf olarak gönder.", "That doesn’t look like a screenshot or it’s too small. Take a screenshot inside the app and send it as a photo.") };
  const yol = `${uye}/${test}/tg-${h.sha.slice(0, 16)}.jpg`;
  const up = await sb.storage.from("kanitlar").upload(yol, new Blob([h.jpg as unknown as ArrayBuffer], { type: "image/jpeg" }), { contentType: "image/jpeg", upsert: false });
  if (up.error && !/exists|Duplicate/i.test(up.error.message ?? "")) return { ok: false, mesaj: hataMetni(up.error, l) };
  const { error } = await sb.rpc("tg_kanit_gonder", { p_tg_id: tgId, p_test: test, p_dosya: yol, p_sha256: h.sha, p_phash: h.phash, p_ekran_saati: zaman.toISOString(), p_cevap: cevap });
  if (error) {
    if (!up.error) await sb.storage.from("kanitlar").remove([yol]); // yalnız bu denemede yüklediğimizi sil
    return { ok: false, mesaj: hataMetni(error, l) };
  }
  return { ok: true, mesaj: "" };
}
