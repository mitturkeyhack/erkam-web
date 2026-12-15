// SSRF koruması: yalnız https, iç/yerel adres yok, alan adı DNS ile çözülüp her IP denetlenir,
// yönlendirmeler elle izlenir (en fazla 3) ve her adımda aynı denetim yapılır.

function ipv4Yasak(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

function ipv6Yasak(ip: string): boolean {
  const s = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (s === "::" || s === "::1") return true;
  const m = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (m) return ipv4Yasak(m[1]);
  if (/^::ffff:/.test(s)) return true;
  const ilk = parseInt(s.split(":")[0] || "0", 16);
  if ((ilk & 0xfe00) === 0xfc00) return true; // fc00::/7
  if ((ilk & 0xffc0) === 0xfe80) return true; // fe80::/10
  if ((ilk & 0xff00) === 0xff00) return true; // çok noktaya yayın
  return false;
}

export function ipYasak(ip: string): boolean {
  return ip.includes(":") ? ipv6Yasak(ip) : ipv4Yasak(ip);
}

type Cozucu = (h: string, t: "A" | "AAAA") => Promise<string[]>;
const varsayilanCozucu: Cozucu = (h, t) => Deno.resolveDns(h, t);

export async function adresGuvenli(u: URL, coz: Cozucu = varsayilanCozucu): Promise<boolean> {
  if (u.protocol !== "https:" || u.username || u.password) return false;
  if (u.port && u.port !== "443") return false;
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
  // Doğrudan IP yazılmışsa
  if (/^[\d.]+$/.test(h) || h.startsWith("[") || h.includes(":")) return !ipYasak(h);
  let ipler: string[] = [];
  for (const t of ["A", "AAAA"] as const) {
    try { ipler = ipler.concat(await coz(h, t)); } catch { /* bu türde kayıt yok */ }
  }
  if (!ipler.length) return false;
  return ipler.every((ip) => !ipYasak(ip));
}

export async function guvenliOku(adres: string, coz: Cozucu = varsayilanCozucu, getir: typeof fetch = fetch): Promise<string> {
  let u: URL;
  try { u = new URL(adres); } catch { return ""; }
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 8000);
  try {
    for (let adim = 0; adim <= 3; adim++) {
      if (!(await adresGuvenli(u, coz))) return "";
      const r = await getir(u, { signal: ac.signal, redirect: "manual", headers: { "User-Agent": "ErkamImece/1.0" } });
      if (r.status >= 300 && r.status < 400) {
        const yer = r.headers.get("location");
        await r.body?.cancel();
        if (!yer) return "";
        u = new URL(yer, u);
        continue;
      }
      if (!r.ok) { await r.body?.cancel(); return ""; }
      return (await r.text()).slice(0, 2_000_000);
    }
    return ""; // 3'ten fazla yönlendirme
  } catch { return ""; } finally { clearTimeout(t); }
}
