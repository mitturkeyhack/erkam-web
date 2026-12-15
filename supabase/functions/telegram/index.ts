// Erkam İmece Telegram Botu — Webhook & Kurulum Edge Function'ı (verify_jwt=false).
// Güvenlik:
//  - Webhook istekleri X-Telegram-Bot-Api-Secret-Token === system_settings.telegram_webhook_secret gerektirir.
//  - Tek seferlik kurulum (?kurulum=1) x-cron-anahtar === system_settings.cron_anahtar gerektirir.
//  - Token yalnız Deno.env.get("TELEGRAM_TOKEN") üzerinden okunur; asla loglanmaz veya dönülmez.
//  - Kullanıcı başına hız sınırı: dakikada 20 mesaj (_tg_hiz_kontrol).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { kanitKaydet } from "./kanit.ts";

const SITE = (Deno.env.get("SITE_URL") ?? "https://erkam-web.vercel.app").replace(/\/+$/, "");
const SUPA_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const WEBHOOK_URL = `${SUPA_URL}/functions/v1/telegram`;

type Lang = "tr" | "en";
type Btn = { text: string; url?: string; callback_data?: string };
type KB = Btn[][];

const CMD_TR = [
  { command: "durum", description: "Testlerim, bugünkü kanıt ve puan" },
  { command: "bugun", description: "Bugün kanıt bekleyenler" },
  { command: "puan", description: "Puan durumun, güven ve hareketler" },
  { command: "vitrin", description: "Katılabileceğin testler" },
  { command: "dil", description: "Dil seç / Language" },
  { command: "yardim", description: "Yardım ve kurallar" },
  { command: "bagla_kaldir", description: "Telegram bağlantısını kaldır" },
];

const CMD_EN = [
  { command: "status", description: "My tests, today’s proofs and points" },
  { command: "today", description: "Proofs due today" },
  { command: "points", description: "Points status, trust and history" },
  { command: "explore", description: "Tests you can join" },
  { command: "language", description: "Language / Dil" },
  { command: "help", description: "Help and rules" },
  { command: "unlink", description: "Remove Telegram link" },
];

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function detectLang(code?: string): Lang {
  return (code ?? "").toLowerCase().startsWith("tr") ? "tr" : "en";
}

function istanbulToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
}

function daysBetween(startYmd: string, todayYmd: string): number {
  const a = Date.parse(startYmd + "T00:00:00Z");
  const b = Date.parse(todayYmd + "T00:00:00Z");
  return Math.floor((b - a) / 86_400_000);
}

function fmtShortDate(iso: string, l: Lang): string {
  const d = new Date(iso);
  const today = istanbulToday();
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(d);
  if (ymd === today) return l === "tr" ? "bugün" : "today";
  const yest = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date(Date.now() - 86_400_000));
  if (ymd === yest) return l === "tr" ? "dün" : "yesterday";
  return new Intl.DateTimeFormat(l === "tr" ? "tr-TR" : "en-GB", {
    timeZone: "Europe/Istanbul",
    day: "numeric",
    month: "short",
  }).format(d);
}

function translateReason(neden: string, l: Lang): string {
  if (l === "tr") return neden;
  const mDay = neden.match(/^Onaylı gün\s*(\d+)/i);
  if (mDay) return `Approved day ${mDay[1]}`;
  if (/tamamlama bonusu/i.test(neden)) return "Completion bonus";
  if (/test açılışı|test başlangıcı/i.test(neden)) return "Test launch";
  if (/testi bırak|iptal|telafi/i.test(neden)) return "Test compensation";
  return neden;
}

const T = (l: Lang, tr: string, en: string) => (l === "tr" ? tr : en);
const pct = (n: unknown, l: Lang) => (l === "tr" ? `%${n}` : `${n}%`);

async function tgCall(token: string, method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json().catch(() => ({ ok: false, status: res.status }));
}

async function syncChatCommands(token: string, chatId: number, l: Lang) {
  await tgCall(token, "setMyCommands", {
    scope: { type: "chat", chat_id: chatId },
    commands: l === "tr" ? CMD_TR : CMD_EN,
  });
}

async function sendMsg(token: string, chatId: number, text: string, kb?: KB) {
  return tgCall(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(kb?.length ? { reply_markup: { inline_keyboard: kb } } : {}),
  });
}

async function editMsg(token: string, chatId: number, messageId: number, text: string, kb?: KB) {
  const r = await tgCall(token, "editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(kb?.length ? { reply_markup: { inline_keyboard: kb } } : {}),
  });
  if (!r?.ok && !String(r?.description ?? "").includes("message is not modified")) {
    return sendMsg(token, chatId, text, kb);
  }
  return r;
}

function kanitAlindi(l: Lang, app: string, gun: number): string {
  return T(l,
    `✅ <b>${esc(app)} · ${gun}. gün kanıtın alındı</b>\nYapay zekâ birkaç dakika içinde kontrol eder; onaylanınca +1 puan ve bildirim gelir.`,
    `✅ <b>${esc(app)} · day ${gun} proof received</b>\nAI checks it within a few minutes; you’ll get +1 point and a message when it’s approved.`);
}
function kanitKb(l: Lang): KB {
  return [[{ text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" }, { text: T(l, "🏅 Puan", "🏅 Points"), callback_data: "puan" }]];
}

function rolLabel(rol: string, l: Lang): string {
  if (rol === "yonetici") return T(l, "yönetici", "admin");
  if (rol === "kidemli") return T(l, "kıdemli", "senior");
  return T(l, "üye", "member");
}

function firstLangPickerView(): { text: string; kb: KB } {
  return {
    text:
      "👋 <b>Erkam İmece’ye hoş geldin!</b>\n" +
      "<i>Welcome to Erkam İmece!</i>\n\n" +
      "🇹🇷 Android geliştiricileri için 14 günlük ücretsiz kapalı test topluluğu.\n" +
      "🇬🇧 Free 14-day closed testing community for Android developers.\n\n" +
      "🌐 <b>Devam etmek için dilini seç · Choose your language:</b>",
    kb: [
      [
        { text: "🇹🇷 Türkçe", callback_data: "setlang:tr" },
        { text: "🇬🇧 English", callback_data: "setlang:en" },
      ],
    ],
  };
}

function unlinkedView(l: Lang): { text: string; kb: KB } {
  const text = T(
    l,
    "👋 <b>Erkam İmece’ye hoş geldin!</b>\n" +
      "Android geliştiricileri birbirinin uygulamasını <b>14 gün</b> kapalı test eder (Google Play’in 12 testçi / 14 gün şartı — tamamen ücretsiz, gerçek insanlar).\n\n" +
      "<b>Bu botla neler yapabilirsin?</b>\n" +
      "⏰ Akşam 20:00 kanıt hatırlatması\n" +
      "✅ Anlık kanıt onay (+1 puan) ve red bildirimleri\n" +
      "🏅 Puan durumunu, testlerini ve vitrini tek dokunuşla gör\n\n" +
      "Başlamak için hesabını bağla:\n" +
      "<b>Hesabım › Ayarlar › Telegram’a bağla</b>",
    "👋 <b>Welcome to Erkam İmece!</b>\n" +
      "Android developers closed-test each other’s apps for <b>14 days</b> (Google Play’s 12 testers / 14 days requirement — 100% free, real people).\n\n" +
      "<b>What you get here:</b>\n" +
      "⏰ Daily proof reminder (20:00 Istanbul time)\n" +
      "✅ Instant proof approval (+1 point) & rejection alerts\n" +
      "🏅 Check your points balance, active tests & Explore in one tap\n\n" +
      "To get started, link your account on the site:\n" +
      "<b>My account › Settings › Connect Telegram</b>"
  );
  const kb: KB = [
    [{ text: T(l, "🔗 Hesabımı bağla", "🔗 Link my account"), url: `${SITE}/hesap.html#telegram` }],
    [
      { text: T(l, "🛍 Vitrin", "🛍 Explore"), callback_data: "vitrin" },
      { text: T(l, "ℹ️ Yardım", "ℹ️ Help"), callback_data: "yardim" },
    ],
    [{ text: l === "tr" ? "🇬🇧 Switch to English" : "🇹🇷 Türkçe’ye geç", callback_data: l === "tr" ? "setlang:en" : "setlang:tr" }],
  ];
  return { text, kb };
}

// deno-lint-ignore no-explicit-any
async function buildDurum(sb: any, p: any, l: Lang): Promise<{ text: string; kb: KB }> {
  const today = istanbulToday();
  const todayLabel = new Intl.DateTimeFormat(l === "tr" ? "tr-TR" : "en-GB", {
    timeZone: "Europe/Istanbul",
    day: "numeric",
    month: "short",
  }).format(new Date());

  const { data: members } = await sb
    .from("test_members")
    .select("test,durum,kazanilan,kacirilan_ust_uste,tests(id,durum,baslangic,apps(ad))")
    .eq("uye", p.id)
    .in("durum", ["aktif", "yedek", "kayitli"]);

  const activeTestIds = (members ?? [])
    // deno-lint-ignore no-explicit-any
    .filter((m: any) => m.durum === "aktif" && m.tests?.durum === "suruyor")
    // deno-lint-ignore no-explicit-any
    .map((m: any) => m.test);

  const proofMap = new Map<string, string>();
  if (activeTestIds.length) {
    const { data: prs } = await sb
      .from("proofs")
      .select("test,gun,durum")
      .eq("uye", p.id)
      .in("test", activeTestIds);
    for (const pr of prs ?? []) {
      const key = `${pr.test}:${pr.gun}`;
      const prev = proofMap.get(key);
      if (!prev || prev === "red" || pr.durum === "onay" || pr.durum === "oto_onay") {
        proofMap.set(key, pr.durum);
      }
    }
  }

  const kayitIds = (members ?? [])
    // deno-lint-ignore no-explicit-any
    .filter((m: any) => m.tests?.durum === "kayit")
    // deno-lint-ignore no-explicit-any
    .map((m: any) => m.test);
  const countMap = new Map<string, number>();
  if (kayitIds.length) {
    const { data: ms } = await sb
      .from("test_members")
      .select("test,durum")
      .in("test", kayitIds)
      .in("durum", ["kayitli", "aktif", "yedek", "bitirdi"]);
    for (const row of ms ?? []) countMap.set(row.test, (countMap.get(row.test) ?? 0) + 1);
  }

  const lines: string[] = [];
  lines.push(`📋 <b>${T(l, "Durumun", "Your status")}</b> · ${esc(todayLabel)}`);

  if (members?.length) {
    lines.push("", `<b>${T(l, "Test ettiklerin", "Testing")}</b>`);
    for (const m of members) {
      const t = m.tests;
      const appName = esc(t?.apps?.ad ?? "—");
      if (t?.durum === "kayit") {
        const c = countMap.get(m.test) ?? 0;
        lines.push(`⚪ ${appName} · ${T(l, `15 kişi bekleniyor (${c}/15)`, `waiting for 15 (${c}/15)`)}`);
      } else if (t?.durum === "suruyor") {
        const dIdx = t.baslangic ? daysBetween(t.baslangic, today) + 1 : 0;
        if (m.durum === "yedek") {
          lines.push(`🔵 ${appName} · ${T(l, "yedektesin", "spare tester")}`);
        } else if (dIdx < 1) {
          lines.push(`🟡 ${appName} · ${T(l, "yarın başlıyor", "starts tomorrow")}`);
        } else {
          const day = Math.min(14, dIdx);
          const pd = proofMap.get(`${m.test}:${day}`);
          let icon = "🔴";
          let st = T(l, "bugün 📸 bekleniyor", "today 📸 due");
          if (pd === "onay" || pd === "oto_onay") {
            icon = "🟢";
            st = T(l, "bugün ✅ onaylandı", "today ✅ approved");
          } else if (pd === "bekliyor" || pd === "itiraz") {
            icon = "🟡";
            st = T(l, "bugün ⏳ kontrol ediliyor", "today ⏳ under review");
          } else if (pd === "red") {
            icon = "🔴";
            st = T(l, "bugün ❌ reddedildi (yeniden yükle)", "today ❌ rejected (re-upload)");
          }
          const warn = m.kacirilan_ust_uste >= 2
            ? T(l, " 🚨 son gün!", " 🚨 last chance!")
            : m.kacirilan_ust_uste === 1
            ? T(l, " ⚠️ dün kaçırdın", " ⚠️ missed yesterday")
            : "";
          lines.push(`${icon} ${appName} · ${T(l, `${day}/14. gün`, `day ${day}/14`)} · ${st}${warn}`);
        }
      }
    }
  } else {
    lines.push("", `<i>${T(l, "Şu an katıldığın aktif bir test yok.", "You’re not in any active test right now.")}</i>`);
  }

  const { data: ownApps } = await sb
    .from("apps")
    .select("id,ad,sahiplik_onay,tests(id,durum,baslangic)")
    .eq("sahip", p.id);

  let hasDev = false;
  const devLines: string[] = [];
  for (const a of ownApps ?? []) {
    // deno-lint-ignore no-explicit-any
    const activeT = (a.tests ?? []).find((t: any) => t.durum === "suruyor" || t.durum === "kayit");
    if (!activeT) continue;
    hasDev = true;
    if (activeT.durum === "kayit") {
      const { count } = await sb
        .from("test_members")
        .select("*", { count: "exact", head: true })
        .eq("test", activeT.id)
        .in("durum", ["kayitli", "aktif", "yedek"]);
      devLines.push(
        `📱 ${esc(a.ad)} · ${
          a.sahiplik_onay
            ? T(l, `kayıt açık (${count ?? 0}/15)`, `sign-ups open (${count ?? 0}/15)`)
            : T(l, "sahiplik onayı bekliyor", "awaiting ownership check")
        }`
      );
    } else if (activeT.durum === "suruyor") {
      const dIdx = activeT.baslangic ? daysBetween(activeT.baslangic, today) + 1 : 0;
      if (dIdx < 1) {
        devLines.push(`📱 ${esc(a.ad)} · ${T(l, "yarın başlıyor", "starts tomorrow")}`);
      } else {
        const day = Math.min(14, dIdx);
        const { count: todayCnt } = await sb
          .from("proofs")
          .select("*", { count: "exact", head: true })
          .eq("test", activeT.id)
          .eq("gun", day)
          .neq("durum", "red");
        const { count: pendingCnt } = await sb
          .from("proofs")
          .select("*", { count: "exact", head: true })
          .eq("test", activeT.id)
          .eq("durum", "bekliyor");
        devLines.push(
          `📱 ${esc(a.ad)} · ${T(l, `${day}/14. gün`, `day ${day}/14`)} · ` +
            T(l, `bugün ${todayCnt ?? 0}/12 kanıt`, `${todayCnt ?? 0}/12 proofs today`) +
            ((pendingCnt ?? 0) > 0 ? T(l, ` · ${pendingCnt} onay bekliyor`, ` · ${pendingCnt} pending`) : "")
        );
      }
    }
  }
  if (devLines.length) {
    lines.push("", `<b>${T(l, "Senin uygulaman", "Your app")}</b>`, ...devLines);
  }

  const borcNote = p.puan < 0
    ? T(l, ` (borç: ${Math.abs(p.puan)} onaylı gün kaldı)`, ` (debt: ${Math.abs(p.puan)} approved days left)`)
    : "";
  lines.push(
    "",
    `🏅 <b>${T(l, "Puan", "Points")}:</b> ${p.puan}${borcNote} · 🛡 ${T(l, "Güven", "Trust")}: ${pct(p.guven, l)}`
  );

  const kb: KB = [
    [
      { text: T(l, "📸 Bugün", "📸 Today"), callback_data: "bugun" },
      { text: T(l, "🏅 Puan durumu", "🏅 Points"), callback_data: "puan" },
    ],
    [
      { text: T(l, "🛍 Vitrin", "🛍 Explore"), callback_data: "vitrin" },
      { text: T(l, "🔄 Yenile", "🔄 Refresh"), callback_data: "durum" },
    ],
  ];
  if (hasDev) {
    kb.push([{ text: T(l, "📊 Geliştirici paneli", "📊 Developer panel"), url: `${SITE}/gelistirici.html` }]);
  }
  kb.push([
    { text: T(l, "🌐 İmece’ye git", "🌐 Go to İmece"), url: `${SITE}/imece.html` },
    { text: l === "tr" ? "🇬🇧 EN" : "🇹🇷 TR", callback_data: l === "tr" ? "setlang:en" : "setlang:tr" },
  ]);
  return { text: lines.join("\n"), kb };
}

// deno-lint-ignore no-explicit-any
async function buildBugun(sb: any, p: any, l: Lang): Promise<{ text: string; kb: KB }> {
  const today = istanbulToday();
  const { data: members } = await sb
    .from("test_members")
    .select("test,durum,kacirilan_ust_uste,tests(id,durum,baslangic,apps(ad,gunluk_soru))")
    .eq("uye", p.id)
    .eq("durum", "aktif");

  // deno-lint-ignore no-explicit-any
  const running = (members ?? []).filter((m: any) => {
    const t = m.tests;
    if (!t || t.durum !== "suruyor" || !t.baslangic) return false;
    const d = daysBetween(t.baslangic, today) + 1;
    return d >= 1 && d <= 14;
  });

  if (!running.length) {
    const kb: KB = [
      [
        { text: T(l, "🛍 Vitrin", "🛍 Explore"), callback_data: "vitrin" },
        { text: T(l, "🏅 Puan", "🏅 Points"), callback_data: "puan" },
      ],
      [{ text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" }],
    ];
    return {
      text: T(
        l,
        `📸 <b>Bugün kanıt gereken aktif testin yok.</b>\n🏅 Puanın: <b>${p.puan}</b> · Vitrinden yeni bir teste katılabilirsin.`,
        `📸 <b>No active test needs proof today.</b>\n🏅 Your points: <b>${p.puan}</b> · You can join a test from Explore.`
      ),
      kb,
    };
  }

  // deno-lint-ignore no-explicit-any
  const ids = running.map((m: any) => m.test);
  const { data: prs } = await sb.from("proofs").select("test,gun,durum").eq("uye", p.id).in("test", ids);
  const doneSet = new Set<string>();
  for (const pr of prs ?? []) {
    if (pr.durum !== "red") doneSet.add(`${pr.test}:${pr.gun}`);
  }

  // deno-lint-ignore no-explicit-any
  const missing: any[] = [];
  const doneNames: string[] = [];
  for (const m of running) {
    const day = daysBetween(m.tests.baslangic, today) + 1;
    const ad = m.tests.apps?.ad ?? "—";
    if (doneSet.has(`${m.test}:${day}`)) doneNames.push(ad);
    else missing.push({ ad, day, soru: m.tests.apps?.gunluk_soru, kac: m.kacirilan_ust_uste });
  }

  if (!missing.length) {
    const kb: KB = [
      [
        { text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" },
        { text: T(l, "🏅 Puan", "🏅 Points"), callback_data: "puan" },
      ],
    ];
    return {
      text: T(
        l,
        `🎉 <b>Bugünlük hepsi tamam!</b> (${doneNames.map(esc).join(", ")})\n🏅 Puanın: <b>${p.puan}</b> · Yarın görüşürüz.`,
        `🎉 <b>All done for today!</b> (${doneNames.map(esc).join(", ")})\n🏅 Your points: <b>${p.puan}</b> · See you tomorrow.`
      ),
      kb,
    };
  }

  const lines = [`📸 <b>${T(l, "Bugün kanıt bekleyenler", "Due today")}</b>`, ""];
  const kb: KB = [];
  for (const m of missing) {
    const warn = m.kac >= 2
      ? T(l, " 🚨 2 gün kaçırdın, son şans!", " 🚨 missed 2 days, last chance!")
      : m.kac === 1
      ? T(l, " ⚠️ dün kaçırdın", " ⚠️ missed yesterday")
      : "";
    lines.push(`• <b>${esc(m.ad)}</b> · ${T(l, `${m.day}/14. gün`, `day ${m.day}/14`)}${warn}`);
    if (m.soru) {
      lines.push(`  ${T(l, "Günün sorusu", "Daily question")}: <i>“${esc(m.soru)}”</i>`);
    }
    kb.push([{ text: T(l, `📸 ${m.ad} — Kanıt yükle`, `📸 Upload for ${m.ad}`), url: `${SITE}/imece.html` }]);
  }
  lines.push("", T(l, "📸 <i>Ekran görüntüsünü doğrudan bu sohbete fotoğraf olarak atabilirsin.</i>", "📸 <i>You can send the screenshot straight to this chat as a photo.</i>"));
  if (doneNames.length) {
    lines.push("", T(l, `Tamamlanan: ${doneNames.map(esc).join(", ")} ✅`, `Done today: ${doneNames.map(esc).join(", ")} ✅`));
  }
  kb.push([
    { text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" },
    { text: T(l, "🏅 Puan", "🏅 Points"), callback_data: "puan" },
  ]);
  return { text: lines.join("\n"), kb };
}

// deno-lint-ignore no-explicit-any
async function buildPuan(sb: any, p: any, l: Lang): Promise<{ text: string; kb: KB }> {
  const [{ data: moves }, { data: mems }] = await Promise.all([
    sb.from("puan_hareketleri").select("miktar,neden,created_at,tests(apps(ad))").eq("uye", p.id).order("id", { ascending: false }).limit(5),
    sb.from("test_members").select("durum,kazanilan").eq("uye", p.id),
  ]);

  let doneTests = 0;
  let activeTests = 0;
  let totalEarned = 0;
  for (const m of mems ?? []) {
    if (m.durum === "bitirdi") doneTests++;
    if (m.durum === "aktif" || m.durum === "yedek" || m.durum === "kayitli") activeTests++;
    totalEarned += Number(m.kazanilan ?? 0);
  }

  const lines: string[] = [
    `🏅 <b>${T(l, "Puan durumun", "Your points")}: ${p.puan}</b>`,
    `🛡 ${T(l, "Güven", "Trust")}: <b>${pct(p.guven, l)}</b> · 👤 ${T(l, "Rol", "Role")}: <b>${rolLabel(p.rol, l)}</b>`,
  ];

  if (p.puan < 0) {
    lines.push(
      `💳 ${T(
        l,
        `Borç: <b>${Math.abs(p.puan)} puan</b> (her onaylı test günü +1 ile kapanır; kapanınca yeni uygulama açabilirsin)`,
        `Balance: <b>${p.puan}</b> (+1 per approved test day; clear it to open another app)`
      )}`
    );
  } else {
    lines.push(
      `📊 ${T(
        l,
        `Toplam kazanılan: <b>${totalEarned}</b> · Biten test: <b>${doneTests}</b> · Süren: <b>${activeTests}</b>`,
        `Total earned: <b>${totalEarned}</b> · Finished tests: <b>${doneTests}</b> · Active: <b>${activeTests}</b>`
      )}`
    );
  }

  if (p.rol === "uye") {
    lines.push(
      `<i>${T(
        l,
        "⭐ Kıdemli olmak için: en az 1 testi bitir + güven ≥ %80",
        "⭐ To become senior: finish at least 1 test + trust ≥ 80%"
      )}</i>`
    );
  }

  if (moves?.length) {
    lines.push("", `<b>${T(l, "Son hareketler", "Recent activity")}</b>`);
    for (const mv of moves) {
      const sign = mv.miktar > 0 ? `+${mv.miktar}` : String(mv.miktar);
      const app = mv.tests?.apps?.ad ? `${esc(mv.tests.apps.ad)} · ` : "";
      lines.push(`${sign} · ${app}${esc(translateReason(String(mv.neden ?? ""), l))} · ${fmtShortDate(mv.created_at, l)}`);
    }
  } else {
    lines.push("", `<i>${T(l, "Henüz puan hareketin yok. Bir teste katılıp ilk onaylı kanıtınla +1 kazan.", "No point activity yet. Join a test to earn +1 per approved day.")}</i>`);
  }

  lines.push("", `<i>${T(l, "Puan satılmaz, paraya çevrilmez; başkasını test ederek kazanılır.", "Points can’t be bought or sold; you earn them by testing others.")}</i>`);

  const kb: KB = [
    [
      { text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" },
      { text: T(l, "📸 Bugün", "📸 Today"), callback_data: "bugun" },
    ],
    [
      { text: T(l, "🛍 Vitrin", "🛍 Explore"), callback_data: "vitrin" },
      { text: T(l, "🌐 Hesabım", "🌐 My account"), url: `${SITE}/hesap.html` },
    ],
  ];
  return { text: lines.join("\n"), kb };
}

// deno-lint-ignore no-explicit-any
async function buildVitrin(sb: any, p: any, l: Lang): Promise<{ text: string; kb: KB }> {
  const { data: rows } = await sb.rpc("imece_vitrin");
  let myTests = new Set<string>();
  if (p) {
    const { data: ms } = await sb.from("test_members").select("test").eq("uye", p.id);
    // deno-lint-ignore no-explicit-any
    myTests = new Set((ms ?? []).map((x: any) => x.test));
  }

  // deno-lint-ignore no-explicit-any
  const open = (rows ?? []).filter((r: any) => r.durum === "kayit" && !myTests.has(r.test)).slice(0, 6);
  const kb: KB = [];

  if (!open.length) {
    const text = T(
      l,
      "🛍 <b>Şu an katılabileceğin açık bir kayıt yok.</b>\nYeni uygulama gelince vitrinde görünür; istersen kendi uygulamanı ekleyebilirsin.",
      "🛍 <b>No open sign-ups right now.</b>\nNew apps appear on Explore; you can also add your own app."
    );
    kb.push([{ text: T(l, "🌐 İmece vitrini", "🌐 Open Explore"), url: `${SITE}/imece.html` }]);
    if (p) {
      kb.push([
        { text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" },
        { text: T(l, "🏅 Puan", "🏅 Points"), callback_data: "puan" },
      ]);
    } else {
      kb.push([{ text: T(l, "🔗 Hesabımı bağla", "🔗 Link my account"), url: `${SITE}/hesap.html#telegram` }]);
    }
    return { text, kb };
  }

  const lines = [`🛍 <b>${T(l, "Katılabileceğin testler", "Tests you can join")}</b>`, ""];
  open.forEach((r: { ad: string; kisi: number; gelistirici: string }, i: number) => {
    lines.push(
      `${i + 1}. <b>${esc(r.ad)}</b> · ${r.kisi}/15 ${T(l, "kişi", "people")}${r.gelistirici ? ` · ${esc(r.gelistirici)}` : ""}`
    );
    kb.push([{ text: T(l, `➕ ${r.ad} — Teste katıl`, `➕ Join ${r.ad}`), url: `${SITE}/imece.html` }]);
  });
  lines.push(
    "",
    `<i>${T(l, "15 kişi (12+3) dolunca 14 gün herkes için aynı gün başlar.", "At 15 people (12+3), the 14 days start the same day for everyone.")}</i>`
  );
  kb.push([{ text: T(l, "🌐 Tüm vitrin", "🌐 Full Explore"), url: `${SITE}/imece.html` }]);
  if (p) {
    kb.push([
      { text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" },
      { text: T(l, "🏅 Puan", "🏅 Points"), callback_data: "puan" },
    ]);
  }
  return { text: lines.join("\n"), kb };
}

function buildYardim(l: Lang, linked: boolean): { text: string; kb: KB } {
  const text = T(
    l,
    "ℹ️ <b>Erkam İmece botu</b>\n\n" +
      "/durum — testlerin, bugünkü kanıtlar ve puanın\n" +
      "/bugun — bugün kanıt bekleyenler\n" +
      "/puan — puan durumun, güven ve son hareketler\n" +
      "/vitrin — katılabileceğin testler\n" +
      "/dil — Türkçe / English\n" +
      "/bagla_kaldir — bağlantıyı kaldır\n\n" +
      "📸 <b>Kanıtı buradan gönder:</b> uygulamanın içindeyken ekran görüntüsü al ve bu sohbete fotoğraf olarak at. Açıklamaya günün sorusunun cevabını yazabilirsin.\n\n" +
      "<b>Kısaca kurallar:</b> 15 kişi (12 asıl + 3 yedek) dolunca 14 gün başlar; her gün 1 ekran görüntüsü; onaylı her gün +1 puan; üst üste 3 gün kaçıran testten çıkar.\n\n" +
      "Soru: erkamsocialmedya@gmail.com · Instagram @erkam.app",
    "ℹ️ <b>Erkam İmece bot</b>\n\n" +
      "/status — your tests, today’s proofs and points\n" +
      "/today — proofs due today\n" +
      "/points — your points, trust and recent activity\n" +
      "/explore — tests you can join\n" +
      "/language — Türkçe / English\n" +
      "/unlink — remove link\n\n" +
      "📸 <b>Send proof here:</b> take a screenshot inside the app and send it to this chat as a photo. Put your answer to the daily question in the caption.\n\n" +
      "<b>Rules in short:</b> 14 days start at 15 people (12 main + 3 spare); 1 screenshot a day; +1 point per approved day; 3 missed days in a row removes you.\n\n" +
      "Questions: erkamsocialmedya@gmail.com · Instagram @erkam.app"
  );
  const kb: KB = [[{ text: T(l, "📜 İmece kuralları", "📜 İmece rules"), url: `${SITE}/yasal.html#imece` }]];
  if (linked) {
    kb.push([
      { text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" },
      { text: T(l, "🏅 Puan", "🏅 Points"), callback_data: "puan" },
    ]);
  } else {
    kb.push([
      { text: T(l, "🔗 Hesabımı bağla", "🔗 Link my account"), url: `${SITE}/hesap.html#telegram` },
      { text: l === "tr" ? "🇬🇧 English" : "🇹🇷 Türkçe", callback_data: l === "tr" ? "setlang:en" : "setlang:tr" },
    ]);
  }
  return { text, kb };
}

function buildDilView(): { text: string; kb: KB } {
  return {
    text: "🌐 <b>Dil seç / Choose language</b>\n<i>Seçimin bot mesajları, komut menüsü ve e-postalar için geçerlidir.\nApplies to bot messages, command menu and emails.</i>",
    kb: [
      [
        { text: "🇹🇷 Türkçe", callback_data: "setlang:tr" },
        { text: "🇬🇧 English", callback_data: "setlang:en" },
      ],
    ],
  };
}

// deno-lint-ignore no-explicit-any
async function handleSetup(_sb: any, token: string, secret: string) {
  const results: Record<string, unknown> = {};
  results.webhook = await tgCall(token, "setWebhook", {
    url: WEBHOOK_URL,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  });
  results.name_default = await tgCall(token, "setMyName", { name: "Erkam İmece" });
  results.name_tr = await tgCall(token, "setMyName", { name: "Erkam İmece", language_code: "tr" });

  results.short_tr = await tgCall(token, "setMyShortDescription", {
    language_code: "tr",
    short_description: "Android 14 gün ücretsiz kapalı test topluluğu · Puan, kanıt hatırlatması ve test takibi. (TR/EN)",
  });
  results.short_en = await tgCall(token, "setMyShortDescription", {
    short_description: "Free 14-day Android closed testing community · Points, daily proof reminders & status. (EN/TR)",
  });

  // "Bu bot ne yapabilir?" — hem TR hem EN (≤512 karakter)
  results.desc_tr = await tgCall(token, "setMyDescription", {
    language_code: "tr",
    description:
      "🇹🇷 Erkam İmece — Android 14 Gün Kapalı Test Topluluğu\n" +
      "Google Play’in 12 testçi / 14 gün şartını gerçek geliştiricilerle ücretsiz tamamla.\n" +
      "• Akşam 20:00 kanıt hatırlatması\n" +
      "• Anlık kanıt onay (+1 puan) & red bildirimleri\n" +
      "• Puan durumu, vitrin ve 14 gün takibi\n\n" +
      "🇬🇧 Erkam İmece — Free 14-Day Android Closed Testing\n" +
      "Meet Google Play’s 12 testers / 14 days rule with real devs. Daily reminders, instant +1 point alerts & status.\n\n" +
      "🌐 erkam-web.vercel.app",
  });
  results.desc_en = await tgCall(token, "setMyDescription", {
    description:
      "🇬🇧 Erkam İmece — Free 14-Day Android Closed Testing\n" +
      "Meet Google Play’s 12 testers / 14 days rule with real Android developers — 100% free.\n" +
      "• Daily proof reminders (20:00 Istanbul)\n" +
      "• Instant proof approval (+1 point) & rejection alerts\n" +
      "• Points balance, Explore & 14-day progress\n\n" +
      "🇹🇷 Türkçe & 🇬🇧 English destekli — /start ile dilini seç.\n\n" +
      "🌐 erkam-web.vercel.app",
  });

  results.cmd_tr = await tgCall(token, "setMyCommands", { language_code: "tr", commands: CMD_TR });
  results.cmd_en = await tgCall(token, "setMyCommands", { commands: CMD_EN });

  const me = await tgCall(token, "getMe", {});
  const info = await tgCall(token, "getWebhookInfo", {});
  return {
    ok: true,
    bot: me?.result ? { id: me.result.id, username: me.result.username, first_name: me.result.first_name } : me,
    webhook_url: info?.result?.url,
    pending_update_count: info?.result?.pending_update_count,
    results,
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const sb = createClient(SUPA_URL, SERVICE_KEY);
  const { data: ayar } = await sb
    .from("system_settings")
    .select("cron_anahtar,telegram_webhook_secret")
    .eq("id", 1)
    .single();
  if (!ayar) return new Response("ayar yok", { status: 500 });

  const token = Deno.env.get("TELEGRAM_TOKEN");
  if (!token) return Response.json({ hata: "TELEGRAM_TOKEN yok" }, { status: 500 });

  const url = new URL(req.url);
  if (url.searchParams.get("kurulum") === "1") {
    const hdr = req.headers.get("x-cron-anahtar") ?? "";
    if (!timingSafeEqual(hdr, ayar.cron_anahtar)) return new Response("yetkisiz", { status: 401 });
    const out = await handleSetup(sb, token, ayar.telegram_webhook_secret);
    return Response.json(out);
  }

  const secretHdr = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!timingSafeEqual(secretHdr, ayar.telegram_webhook_secret)) {
    return new Response("yetkisiz", { status: 401 });
  }

  // deno-lint-ignore no-explicit-any
  let upd: any;
  try {
    upd = await req.json();
  } catch {
    return new Response("ok");
  }

  const msg = upd.message;
  const cb = upd.callback_query;
  const from = msg?.from ?? cb?.from;
  const chat = msg?.chat ?? cb?.message?.chat;
  if (!from?.id || !chat?.id) return new Response("ok");
  if (chat.type !== "private") return new Response("ok");

  // Kullanıcı başına hız sınırı: dakikada 20
  const { data: hits } = await sb.rpc("_tg_hiz_kontrol", { p_tg_id: from.id, p_max: 20, p_saniye: 60 });
  const h = Number(hits ?? 0);
  if (h > 20) {
    if (cb?.id) await tgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });
    if (h === 21) {
      const fl = detectLang(from.language_code);
      await sendMsg(token, chat.id, T(fl, "🐢 Biraz yavaşla lütfen, bir dakika sonra tekrar dene.", "🐢 Please slow down, try again in a minute."));
    }
    return new Response("ok");
  }

  // Profil + kalıcı Telegram dil tercihi
  const [{ data: prof }, { data: tgPref }] = await Promise.all([
    sb
      .from("profiles")
      .select("id,ad,dil,dil_secildi,puan,guven,rol,tg_hatirlatma,tg_onay,telegram_id")
      .eq("telegram_id", from.id)
      .maybeSingle(),
    sb.from("telegram_dil").select("dil").eq("tg_id", from.id).maybeSingle(),
  ]);

  let l: Lang = prof
    ? (prof.dil === "tr" ? "tr" : "en")
    : tgPref?.dil
    ? (tgPref.dil === "tr" ? "tr" : "en")
    : detectLang(from.language_code);

  // ---------- CALLBACK QUERY ----------
  if (cb) {
    const data = String(cb.data ?? "");
    const mid = cb.message?.message_id;
    await tgCall(token, "answerCallbackQuery", { callback_query_id: cb.id });

    if (data === "setlang:tr" || data === "setlang:en") {
      const nl: Lang = data === "setlang:tr" ? "tr" : "en";
      l = nl;
      // Hem telegram_dil tablosuna kalıcı kaydet hem sohbetin / komut menüsünü anında o dile çevir!
      await Promise.all([
        sb.from("telegram_dil").upsert({ tg_id: from.id, dil: nl, updated_at: new Date().toISOString() }),
        syncChatCommands(token, chat.id, nl),
        ...(prof ? [sb.from("profiles").update({ dil: nl, dil_secildi: true }).eq("id", prof.id)] : []),
      ]);
      if (prof) {
        prof.dil = nl;
        const v = await buildDurum(sb, prof, nl);
        const header = nl === "tr"
          ? "✅ <b>Dil Türkçe olarak ayarlandı</b> (bot, komut menüsü ve e-postalar).\n\n"
          : "✅ <b>Language set to English</b> (bot, command menu and emails).\n\n";
        await editMsg(token, chat.id, mid, header + v.text, v.kb);
      } else {
        const v = unlinkedView(nl);
        const header = nl === "tr" ? "✅ <b>Dil: Türkçe</b>\n\n" : "✅ <b>Language: English</b>\n\n";
        await editMsg(token, chat.id, mid, header + v.text, v.kb);
      }
      return new Response("ok");
    }

    if (data === "vitrin") {
      const v = await buildVitrin(sb, prof, l);
      await editMsg(token, chat.id, mid, v.text, v.kb);
      return new Response("ok");
    }

    if (data === "dil") {
      const v = buildDilView();
      await editMsg(token, chat.id, mid, v.text, v.kb);
      return new Response("ok");
    }

    if (data === "yardim") {
      const v = buildYardim(l, !!prof);
      await editMsg(token, chat.id, mid, v.text, v.kb);
      return new Response("ok");
    }

    if (!prof) {
      const v = unlinkedView(l);
      await editMsg(token, chat.id, mid, v.text, v.kb);
      return new Response("ok");
    }

    if (data.startsWith("kt:")) {
      const test = data.slice(3);
      const { data: bek } = await sb.from("telegram_bekleyen_kanit").select("file_id,cevap,zaman").eq("tg_id", from.id).maybeSingle();
      if (!bek || Date.now() - Date.parse(bek.zaman) > 30 * 60_000) {
        await editMsg(token, chat.id, mid, T(l, "⌛ Bu fotoğrafın süresi doldu. Ekran görüntüsünü yeniden gönder.", "⌛ That photo expired. Send the screenshot again."));
        return new Response("ok");
      }
      await editMsg(token, chat.id, mid, T(l, "⏳ Kanıtın kaydediliyor…", "⏳ Saving your proof…"));
      const { data: liste } = await sb.rpc("tg_bugun_testler", { p_tg_id: from.id });
      // deno-lint-ignore no-explicit-any
      const sec = (liste ?? []).find((x: any) => x.test === test);
      if (!sec) {
        await editMsg(token, chat.id, mid, T(l, "Bu test için bugün kanıt gerekmiyor ya da zaten gönderilmiş.", "No proof needed for this test today, or it was already sent."));
        return new Response("ok");
      }
      const r = await kanitKaydet(sb, token, from.id, sec.uye, sec.test, bek.file_id, bek.cevap, new Date(bek.zaman), l);
      await sb.from("telegram_bekleyen_kanit").delete().eq("tg_id", from.id);
      await editMsg(token, chat.id, mid, r.ok ? kanitAlindi(l, sec.uygulama, sec.gun) : "⚠️ " + r.mesaj, r.ok ? kanitKb(l) : undefined);
      return new Response("ok");
    }

    if (data.startsWith("kk:")) {
      const onay = data.startsWith("kk:o:");
      const proof = data.slice(5);
      const sonuc: string = (await sb.rpc("tg_kanit_karar", { p_tg_id: from.id, p_proof: proof, p_onay: onay })).data ?? "hata";
      let not = "";
      if (sonuc === "onay") not = T(l, "✅ Onayladın. Testçiye +1 puan verildi.", "✅ Approved. The tester got +1 point.");
      else if (sonuc === "red") not = T(l, "❌ Reddettin. Testçi bugün yeniden yükleyebilir ya da 72 saat içinde itiraz edebilir.", "❌ Rejected. The tester can re-upload today or appeal within 72 hours.");
      else if (sonuc.startsWith("zaten:")) not = T(l, "ℹ️ Bu kanıta zaten karar verilmiş.", "ℹ️ This proof was already decided.");
      else not = T(l, "⚠️ Bu kanıta karar veremezsin.", "⚠️ You can’t decide on this proof.");
      const eski = String(cb.message?.caption ?? cb.message?.text ?? "");
      const yeni = (eski ? esc(eski) + "\n\n" : "") + "<b>" + not + "</b>";
      const kb: KB = [[{ text: T(l, "📊 Geliştirici paneli", "📊 Developer panel"), url: `${SITE}/gelistirici.html#kanitlar` }]];
      const r = cb.message?.photo
        ? await tgCall(token, "editMessageCaption", { chat_id: chat.id, message_id: mid, caption: yeni.slice(0, 1000), parse_mode: "HTML", reply_markup: { inline_keyboard: kb } })
        : await editMsg(token, chat.id, mid, yeni, kb);
      if (!r?.ok) await sendMsg(token, chat.id, not, kb);
      return new Response("ok");
    }

    if (data === "mute:gelistirici" || data === "unmute:gelistirici") {
      const on = data.startsWith("unmute:");
      await sb.from("profiles").update({ tg_gelistirici: on }).eq("id", prof.id);
      await sendMsg(token, chat.id, on
        ? T(l, "🔔 Onay bekleyen kanıt bildirimleri açıldı.", "🔔 Pending-proof alerts are on.")
        : T(l, "🔕 Onay bekleyen kanıt bildirimleri kapatıldı. Kanıtlara geliştirici panelinden bakabilirsin.", "🔕 Pending-proof alerts are off. You can review proofs in the developer console."),
        [[{ text: on ? T(l, "🔕 Kapat", "🔕 Turn off") : T(l, "🔔 Tekrar aç", "🔔 Turn back on"), callback_data: on ? "mute:gelistirici" : "unmute:gelistirici" }]]);
      return new Response("ok");
    }

    if (data === "durum") {
      const v = await buildDurum(sb, prof, l);
      await editMsg(token, chat.id, mid, v.text, v.kb);
    } else if (data === "bugun") {
      const v = await buildBugun(sb, prof, l);
      await editMsg(token, chat.id, mid, v.text, v.kb);
    } else if (data === "puan") {
      const v = await buildPuan(sb, prof, l);
      await editMsg(token, chat.id, mid, v.text, v.kb);
    } else if (data === "mute:hatirlatma" || data === "unmute:hatirlatma") {
      const on = data.startsWith("unmute:");
      await sb.from("profiles").update({ tg_hatirlatma: on }).eq("id", prof.id);
      await sendMsg(
        token,
        chat.id,
        on
          ? T(l, "🔔 Akşam 20:00 hatırlatması tekrar açıldı.", "🔔 Evening 20:00 reminder turned back on.")
          : T(l, "🔕 Akşam 20:00 hatırlatması kapatıldı. İstediğin zaman buradan ya da Hesabım › Ayarlar’dan açabilirsin.", "🔕 Evening 20:00 reminder turned off. You can re-enable it here or in My account › Settings."),
        [[{ text: on ? T(l, "🔕 Kapat", "🔕 Turn off") : T(l, "🔔 Tekrar aç", "🔔 Turn back on"), callback_data: on ? "mute:hatirlatma" : "unmute:hatirlatma" }]]
      );
    } else if (data === "mute:onay" || data === "unmute:onay") {
      const on = data.startsWith("unmute:");
      await sb.from("profiles").update({ tg_onay: on }).eq("id", prof.id);
      await sendMsg(
        token,
        chat.id,
        on
          ? T(l, "🔔 Kanıt onay (+1 puan) bildirimleri tekrar açıldı.", "🔔 Proof approval (+1 point) messages turned back on.")
          : T(l, "🔕 Kanıt onay (+1 puan) bildirimleri kapatıldı. İstediğin zaman buradan ya da Hesabım › Ayarlar’dan açabilirsin.", "🔕 Proof approval (+1 point) messages turned off. You can re-enable them here or in My account › Settings."),
        [[{ text: on ? T(l, "🔕 Kapat", "🔕 Turn off") : T(l, "🔔 Tekrar aç", "🔔 Turn back on"), callback_data: on ? "mute:onay" : "unmute:onay" }]]
      );
    } else if (data === "unlink:yes") {
      await sb
        .from("profiles")
        .update({ telegram_id: null, telegram_ad: null, telegram_bagli_at: null, tg_kod_hash: null, tg_kod_bitis: null })
        .eq("id", prof.id);
      await editMsg(
        token,
        chat.id,
        mid,
        T(l, "🔓 Bağlantı kaldırıldı. Yeniden bağlamak için: Hesabım › Ayarlar › Telegram.", "🔓 Unlinked. To reconnect: My account › Settings › Telegram."),
        [[{ text: T(l, "🌐 Hesabım", "🌐 My account"), url: `${SITE}/hesap.html#telegram` }]]
      );
    } else if (data === "unlink:no") {
      await editMsg(token, chat.id, mid, T(l, "👍 Vazgeçildi, bağlantın duruyor.", "👍 Cancelled, your link stays active."));
    }
    return new Response("ok");
  }

  // ---------- TEXT / COMMANDS ----------
  // 📸 Fotoğraf (ya da görsel dosya) = kanıt
  const foto = Array.isArray(msg?.photo) && msg.photo.length ? msg.photo[msg.photo.length - 1] : null;
  const belge = msg?.document && /^image\//.test(String(msg.document.mime_type ?? "")) ? msg.document : null;
  if (foto || belge) {
    if (!prof) {
      const v = unlinkedView(l);
      await sendMsg(token, chat.id, T(l, "📸 Kanıt göndermek için önce hesabını bağla.\n\n", "📸 Link your account first to send proofs.\n\n") + v.text, v.kb);
      return new Response("ok");
    }
    const fileId = String((foto ?? belge).file_id);
    const cevap = String(msg.caption ?? "").trim().slice(0, 200) || null;
    const zaman = new Date((msg.date ?? Math.floor(Date.now() / 1000)) * 1000);
    const { data: liste } = await sb.rpc("tg_bugun_testler", { p_tg_id: from.id });
    // deno-lint-ignore no-explicit-any
    const testler = (liste ?? []) as any[];
    if (!testler.length) {
      await sendMsg(token, chat.id, T(l, "📸 Bugün kanıt bekleyen bir testin yok. Hepsini göndermişsin ya da şu an süren bir testte değilsin.", "📸 No test needs a proof from you today. Either you’re all done or you’re not in a running test."),
        [[{ text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" }, { text: T(l, "🛍 Vitrin", "🛍 Explore"), callback_data: "vitrin" }]]);
      return new Response("ok");
    }
    if (testler.length === 1) {
      const t = testler[0];
      const bekle = await sendMsg(token, chat.id, T(l, "⏳ Kanıtın kaydediliyor…", "⏳ Saving your proof…"));
      const r = await kanitKaydet(sb, token, from.id, t.uye, t.test, fileId, cevap, zaman, l);
      const mid2 = bekle?.result?.message_id;
      if (mid2) await editMsg(token, chat.id, mid2, r.ok ? kanitAlindi(l, t.uygulama, t.gun) : "⚠️ " + r.mesaj, r.ok ? kanitKb(l) : undefined);
      else await sendMsg(token, chat.id, r.ok ? kanitAlindi(l, t.uygulama, t.gun) : "⚠️ " + r.mesaj, r.ok ? kanitKb(l) : undefined);
      return new Response("ok");
    }
    await sb.from("telegram_bekleyen_kanit").upsert({ tg_id: from.id, file_id: fileId, cevap, zaman: zaman.toISOString() });
    await sendMsg(token, chat.id, T(l, "📸 Bu ekran görüntüsü hangi uygulama için?", "📸 Which app is this screenshot for?"),
      testler.slice(0, 8).map((t) => [{ text: `${t.uygulama} · ${T(l, `${t.gun}. gün`, `day ${t.gun}`)}`, callback_data: `kt:${t.test}` }]));
    return new Response("ok");
  }

  const raw = String(msg?.text ?? "").trim();
  if (!raw) return new Response("ok");

  const parts = raw.split(/\s+/);
  const cmd = parts[0].split("@")[0].toLowerCase();
  const arg = parts.slice(1).join(" ").trim();

  // /start <kod> — Hesap bağlama
  if (cmd === "/start" && arg) {
    const hash = await sha256Hex(arg);
    const { data: target } = await sb
      .from("profiles")
      .select("id,ad,dil,dil_secildi,puan,guven,rol,telegram_id")
      .eq("tg_kod_hash", hash)
      .gt("tg_kod_bitis", new Date().toISOString())
      .maybeSingle();

    if (!target) {
      await sendMsg(
        token,
        chat.id,
        T(
          l,
          "⌛ Bu bağlantının süresi dolmuş (15 dk) ya da zaten kullanılmış.\nHesabım sayfasından yeniden <b>Telegram’a bağla</b> düğmesine bas.",
          "⌛ This link has expired (15 min) or was already used.\nTap <b>Connect Telegram</b> again on your My account page."
        ),
        [[{ text: T(l, "🌐 Hesabım", "🌐 My account"), url: `${SITE}/hesap.html#telegram` }]]
      );
      return new Response("ok");
    }

    if (prof && prof.id !== target.id) {
      await sendMsg(
        token,
        chat.id,
        T(
          l,
          "⚠️ Bu Telegram hesabı zaten başka bir Erkam hesabına bağlı. Önce /bagla_kaldir ile bağlantıyı kaldır, sonra yeniden dene.",
          "⚠️ This Telegram account is already linked to another Erkam account. Run /unlink first, then try again."
        )
      );
      return new Response("ok");
    }

    // Dil önceliği: 1) Botta az önce seçtiği dil (telegram_dil) 2) Sitede seçtiği dil 3) Telegram dili
    const finalLang: Lang = tgPref?.dil
      ? (tgPref.dil === "tr" ? "tr" : "en")
      : target.dil_secildi
      ? (target.dil === "tr" ? "tr" : "en")
      : detectLang(from.language_code);

    const tgAd = from.username ? `@${from.username}` : [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 60) || null;

    await Promise.all([
      sb
        .from("profiles")
        .update({
          telegram_id: from.id,
          telegram_ad: tgAd,
          telegram_bagli_at: new Date().toISOString(),
          tg_kod_hash: null,
          tg_kod_bitis: null,
          dil: finalLang,
          dil_secildi: true,
        })
        .eq("id", target.id),
      sb.from("telegram_dil").upsert({ tg_id: from.id, dil: finalLang, updated_at: new Date().toISOString() }),
      syncChatCommands(token, chat.id, finalLang),
    ]);

    const first = esc((target.ad || "").split(" ")[0] || (from.first_name ?? ""));
    const welcome = T(
      finalLang,
      `👋 <b>Merhaba${first ? ` ${first}` : ""}!</b>\n` +
        `Telegram hesabın Erkam İmece’ye bağlandı.\n\n` +
        `🏅 <b>Puanın:</b> ${target.puan} · 🛡 <b>Güven:</b> ${pct(target.guven, finalLang)}\n\n` +
        `Artık şunları buradan alacaksın:\n` +
        `⏰ Akşam 20:00 kanıt hatırlatması\n` +
        `✅ Kanıt onay (+1 puan) ve red sonuçları\n` +
        `🚀 Test başlıyor / bitti ve sıra bildirimleri\n\n` +
        `<i>Dil: Türkçe · Değiştirmek için aşağıdaki düğmeye bas ya da /dil yaz</i>`,
      `👋 <b>Hi${first ? ` ${first}` : ""}!</b>\n` +
        `Your Telegram is now linked to Erkam İmece.\n\n` +
        `🏅 <b>Points:</b> ${target.puan} · 🛡 <b>Trust:</b> ${pct(target.guven, finalLang)}\n\n` +
        `You’ll get here:\n` +
        `⏰ 20:00 (Istanbul) proof reminder\n` +
        `✅ Proof approvals (+1 point) & rejections\n` +
        `🚀 Test start / end and queue alerts\n\n` +
        `<i>Language: English · Change any time below or with /language</i>`
    );

    await sendMsg(token, chat.id, welcome, [
      [
        { text: T(finalLang, "📋 Durumum", "📋 My status"), callback_data: "durum" },
        { text: T(finalLang, "📸 Bugün", "📸 Today"), callback_data: "bugun" },
      ],
      [
        { text: T(finalLang, "🏅 Puan durumu", "🏅 Points"), callback_data: "puan" },
        { text: T(finalLang, "🛍 Vitrin", "🛍 Explore"), callback_data: "vitrin" },
      ],
      [{ text: finalLang === "tr" ? "🇬🇧 Switch to English" : "🇹🇷 Türkçe’ye geç", callback_data: finalLang === "tr" ? "setlang:en" : "setlang:tr" }],
    ]);
    return new Response("ok");
  }

  if (cmd === "/dil" || cmd === "/language") {
    const v = buildDilView();
    await sendMsg(token, chat.id, v.text, v.kb);
    return new Response("ok");
  }
  if (cmd === "/yardim" || cmd === "/help") {
    const v = buildYardim(l, !!prof);
    await sendMsg(token, chat.id, v.text, v.kb);
    return new Response("ok");
  }
  if (cmd === "/vitrin" || cmd === "/explore") {
    const v = await buildVitrin(sb, prof, l);
    await sendMsg(token, chat.id, v.text, v.kb);
    return new Response("ok");
  }

  // Bağlı değilse: ilk /start'ta dil seçimi göster, dil zaten seçildiyse seçili dilde karşılama
  if (!prof) {
    if (cmd === "/start" && !tgPref) {
      const v = firstLangPickerView();
      await sendMsg(token, chat.id, v.text, v.kb);
    } else {
      const v = unlinkedView(l);
      await sendMsg(token, chat.id, v.text, v.kb);
    }
    return new Response("ok");
  }

  if (cmd === "/start" || cmd === "/durum" || cmd === "/status") {
    const v = await buildDurum(sb, prof, l);
    await sendMsg(token, chat.id, v.text, v.kb);
  } else if (cmd === "/bugun" || cmd === "/today") {
    const v = await buildBugun(sb, prof, l);
    await sendMsg(token, chat.id, v.text, v.kb);
  } else if (cmd === "/puan" || cmd === "/points") {
    const v = await buildPuan(sb, prof, l);
    await sendMsg(token, chat.id, v.text, v.kb);
  } else if (cmd === "/bagla_kaldir" || cmd === "/unlink") {
    await sendMsg(
      token,
      chat.id,
      T(
        l,
        "Telegram bağlantısı kaldırılsın mı? Bot artık sana mesaj göndermez; e-postalar devam eder.",
        "Unlink Telegram? The bot will stop messaging you; emails continue."
      ),
      [
        [
          { text: T(l, "✅ Evet, kaldır", "✅ Yes, unlink"), callback_data: "unlink:yes" },
          { text: T(l, "Vazgeç", "Cancel"), callback_data: "unlink:no" },
        ],
      ]
    );
  } else {
    await sendMsg(
      token,
      chat.id,
      T(l, "Komut seçebilirsin:", "Pick a command:"),
      [
        [
          { text: T(l, "📋 Durumum", "📋 My status"), callback_data: "durum" },
          { text: T(l, "📸 Bugün", "📸 Today"), callback_data: "bugun" },
        ],
        [
          { text: T(l, "🏅 Puan durumu", "🏅 Points"), callback_data: "puan" },
          { text: T(l, "🛍 Vitrin", "🛍 Explore"), callback_data: "vitrin" },
        ],
        [
          { text: "🌐 Dil / Language", callback_data: "dil" },
          { text: T(l, "ℹ️ Yardım", "ℹ️ Help"), callback_data: "yardim" },
        ],
      ]
    );
  }

  return new Response("ok");
});
