import { notFound } from "next/navigation";
import { LANGS } from "@/models";
import { getRates, money } from "@/lib/rates";
import { getHomepage, pickText } from "@/lib/queries";
import { getKse } from "@/lib/psx";
import { getFuel } from "@/lib/fuel";
import { alt } from "@/lib/utilPage";
import UtilShell from "@/components/UtilShell";
import { QuickAnswer } from "@/components/Faq";

export const revalidate = 1800;

const fmt = (lang, opts, d = new Date()) => {
  try { return new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-GB", { timeZone: "Asia/Karachi", ...opts }).format(d); } catch { return ""; }
};
const dayLine = (lang) => fmt(lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const hijri = (lang) => {
  try { return new Intl.DateTimeFormat(lang === "ur" ? "ur-PK-u-ca-islamic-umalqura" : "en-GB-u-ca-islamic-umalqura", { timeZone: "Asia/Karachi", day: "numeric", month: "long", year: "numeric" }).format(new Date()); } catch { return ""; }
};

export async function generateMetadata({ params }) {
  const { lang } = await params;
  if (!LANGS.includes(lang)) return {};
  const d = dayLine(lang);
  return {
    title: lang === "ur" ? `آج کا دن — ${d}: ریٹ، نماز، اہم خبریں` : `Today in Pakistan — ${d}: rates, prayer times, top news`,
    description: lang === "ur"
      ? `${d}: آج کی تاریخ (عیسوی اور ہجری)، سونے، ڈالر اور پیٹرول کا نرخ، KSE-100، نماز کے اوقات اور آج کی اہم خبریں ایک صفحے پر۔`
      : `${d}: today's date (Gregorian and Hijri), gold, dollar and petrol rates, KSE-100, prayer times and the top news of the day on one page.`,
    alternates: alt(lang, "/today"),
  };
}

export default async function TodayPage({ params }) {
  const { lang } = await params;
  if (!LANGS.includes(lang)) notFound();
  const ur = lang === "ur";
  const [rates, fuel, kse, home] = await Promise.all([getRates().catch(() => null), getFuel().catch(() => null), getKse().catch(() => null), getHomepage().catch(() => null)]);
  const usd = rates?.fx?.find((c) => c.code === "USD")?.pkr;
  const gold = rates?.gold?.tola24;
  const since = Date.now() - 36 * 3600e3;
  const top = (home?.latest || []).filter((a) => new Date(a.publishedAt).getTime() > since && ["pakistan", "politics", "economy", "sports"].includes(a.category)).slice(0, 6);
  const d = dayLine(lang), h = hijri(lang);
  const rows = [
    gold && [ur ? "سونا · 24 قیراط · فی تولہ" : "Gold · 24K · per tola", `${money(gold)} PKR`, "gold-rate"],
    usd && [ur ? "امریکی ڈالر" : "US dollar", `${money(usd, 2)} PKR`, "dollar-rate"],
    fuel?.petrol && [ur ? "پیٹرول · فی لیٹر" : "Petrol · per litre", `${money(fuel.petrol, 2)} PKR`, "petrol-price"],
    fuel?.diesel && [ur ? "ڈیزل · فی لیٹر" : "Diesel · per litre", `${money(fuel.diesel, 2)} PKR`, "petrol-price"],
    kse?.close && ["KSE-100", `${money(kse.close, 2)}${kse.pct != null ? ` (${kse.pct > 0 ? "+" : ""}${kse.pct}%)` : ""}`, "psx"],
  ].filter(Boolean);
  const qa = ur
    ? `آج ${d} ہے${h ? ` (ہجری: ${h})` : ""}۔${gold ? ` 24 قیراط سونا **${money(gold)} PKR** فی تولہ` : ""}${usd ? `${gold ? "،" : ""} امریکی ڈالر **${money(usd, 2)} PKR**` : ""}${fuel?.petrol ? `، اور پیٹرول **${money(fuel.petrol, 2)} PKR** فی لیٹر ہے` : ""}۔`
    : `Today is ${d}${h ? ` (Hijri: ${h})` : ""}.${gold ? ` 24K gold is **${money(gold)} PKR** per tola` : ""}${usd ? `${gold ? "," : ""} the US dollar is **${money(usd, 2)} PKR**` : ""}${fuel?.petrol ? `, and petrol is **${money(fuel.petrol, 2)} PKR** per litre` : ""}.`;
  return (
    <UtilShell lang={lang} current="today" h1={ur ? `آج کا دن — ${d}` : `Today in Pakistan — ${d}`}
      lede={ur ? "آج کی تاریخ، نرخ، نماز کے اوقات اور اہم خبریں، سب ایک جگہ۔ ہر روز اپ ڈیٹ ہوتا ہے۔" : "Today's date, rates, prayer times and the top news, all in one place. Updated every day."}>
      <QuickAnswer>{qa}</QuickAnswer>
      {h && <p>{ur ? "ہجری تاریخ" : "Hijri date"}: <strong>{h}</strong> <small>{ur ? "(سعودی کیلنڈر کے مطابق؛ پاکستان میں رویتِ ہلال سے ایک دن کا فرق ہو سکتا ہے)" : "(Umm al-Qura calendar; Pakistan's moon sighting can differ by a day)"}</small></p>}
      {rows.length > 0 && (
        <>
          <h2>{ur ? "آج کے نرخ" : "Today's rates"}</h2>
          <div className="stat-row">
            {rows.map(([k, v, link]) => (
              <a key={k} className="stat" href={`/${lang}/${link}`}><span className="st-k">{k}</span><strong dir="ltr">{v}</strong></a>
            ))}
          </div>
        </>
      )}
      <h2>{ur ? "نماز کے اوقات" : "Prayer times"}</h2>
      <p><a href={`/${lang}/prayer-times`}>{ur ? "اپنے شہر کے آج کے نماز کے اوقات دیکھیں ←" : "See today's prayer times for your city →"}</a></p>
      {top.length > 0 && (
        <>
          <h2>{ur ? "آج کی اہم خبریں" : "Top news today"}</h2>
          <ul>
            {top.map((a) => { const t = pickText(a, lang); return <li key={a.slug}><a href={`/${lang}/news/${a.slug}`}>{t.title}</a></li>; })}
          </ul>
        </>
      )}
      <p><small>{ur ? "نرخ اور اوقات معلومات کے لیے ہیں؛ خرید و فروخت سے پہلے اپنی مقامی مارکیٹ سے تصدیق کر لیں۔" : "Rates and timings are for information; confirm with your local market before trading."}</small></p>
    </UtilShell>
  );
}
