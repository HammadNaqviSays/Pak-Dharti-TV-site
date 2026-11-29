import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { Article, LANGS } from "@/models";
import { GUIDE, GROUPS, CHECKED, CHECKED_UR } from "@/lib/guideData";
import { SITE } from "@/lib/site";

export const revalidate = 600;

export async function generateMetadata({ params }) {
  const { lang } = await params;
  if (!LANGS.includes(lang)) return {};
  const ur = lang === "ur";
  return {
    title: ur ? "مفید معلومات: سرکاری رہنما، فیس اور ہیلپ لائن نمبر" : "Useful information: official guides, fees and helpline numbers",
    description: ur ? "پاسپورٹ، شناختی کارڈ، HEC، IBCC، MOFA، NTN، ڈرائیونگ لائسنس اور صحت کی گائیڈز، اور ہیلپ لائن نمبر، سرکاری ذرائع کے ساتھ۔" : "Official guides and fees for passports, ID cards, HEC, IBCC and MOFA attestation, NTN, driving licences and health, plus helpline numbers, with their sources.",
    alternates: { canonical: `/${lang}/help`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}/help`])) },
  };
}

export default async function HelpPage({ params }) {
  const { lang } = await params;
  if (!LANGS.includes(lang)) notFound();
  const ur = lang === "ur";
  let slugs = {};
  try {
    await connectDB();
    const rows = await Article.find({ status: "published", tags: { $in: GUIDE.map((g) => `guide:${g.key}`) } }).select("slug tags").lean();
    for (const r of rows) slugs[(r.tags.find((t) => t.startsWith("guide:")) || "").slice(6)] = r.slug;
  } catch {}
  const l = ur ? "ur" : "en";
  const faqs = GUIDE.filter((g) => !g.faqBox).flatMap((g) => g.faq || []);   // guides with their own page carry their own FAQ markup there: not repeated here
  const ld = faqs.length ? { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f[l][0], acceptedAnswer: { "@type": "Answer", text: f[l][1] } })) } : null;
  return (
    <div className="wrap info-page" dir={ur ? "rtl" : "ltr"} lang={l}>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />}
      <h1 className="page-title">{ur ? "مفید معلومات" : "Useful information"}</h1>
      <p className="tm-intro">{ur ? `ہیلپ لائن نمبر اور سرکاری سہولتیں، صرف سرکاری ذرائع سے۔ آخری بار تصدیق: ${CHECKED_UR}` : `Helpline numbers and public services, taken only from official sources. Last checked: ${CHECKED}.`}</p>
      <nav aria-label={ur ? "موضوعات" : "Topics"} style={{ display: "flex", gap: ".5rem", flexWrap: "wrap", margin: "0 0 1rem" }}>
        {GROUPS.map((grp) => <a key={grp.id} href={`#${grp.id}`} className="btn" style={{ textDecoration: "none" }}>{grp[l]}</a>)}
      </nav>
      {GROUPS.map((grp) => (
        <div key={grp.id} id={grp.id}>
        <h2 className="sec-title" style={{ margin: "1.6rem 0 .4rem" }}>{grp[l]}</h2>
        {grp.keys.map((k) => GUIDE.find((x) => x.key === k)).filter(Boolean).map((g) => g.faqBox ? (
          slugs[g.key] ? (
            <section key={g.key} style={{ border: "1px solid #ddd", borderRadius: 12, padding: "1rem", margin: ".7rem 0", background: "#fff" }}>
              <h3 style={{ margin: "0 0 .35rem" }}><a href={`/${lang}/news/${slugs[g.key]}`}>{g[l].title}</a></h3>
              <p style={{ margin: "0 0 .4rem" }}>{g[l].summary}</p>
              <p style={{ margin: 0, fontSize: ".85rem", color: "#555" }}>{ur ? "آخری بار تصدیق: " : "Last checked: "}{g.checked ? g.checked[ur ? 1 : 0] : ""} · <a href={`/${lang}/news/${slugs[g.key]}`}>{ur ? "پوری گائیڈ پڑھیں ←" : "Read the full guide →"}</a></p>
            </section>
          ) : null
        ) : (
        <section key={g.key} style={{ border: "1px solid #ddd", borderRadius: 12, padding: "1rem", margin: "1rem 0", background: "#fff" }}>
          <h2 style={{ marginTop: 0 }}>{slugs[g.key] ? <a href={`/${lang}/news/${slugs[g.key]}`}>{g[l].title}</a> : g[l].title}</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {g.rows.map((r) => (
              <li key={r.n + r[l].slice(0, 12)} style={{ display: "flex", gap: ".8rem", alignItems: "baseline", padding: ".35rem 0", borderTop: "1px solid #eee" }}>
                {r.n ? <a href={`tel:${r.n}`} style={{ fontWeight: 800, fontSize: "1.5rem", color: "#9b0016", minWidth: "4.5rem", direction: "ltr", textDecoration: "none" }}>{r.n}</a> : null}
                <span>{r[l]}</span>
              </li>
            ))}
          </ul>
          {(g.pdf || g.card) && <p style={{ margin: ".7rem 0 0", display: "flex", gap: ".6rem", flexWrap: "wrap" }}>{g.pdf && <a className="btn publish" href={g.pdf} download>{ur ? "پی ڈی ایف ڈاؤن لوڈ کریں" : "Download the PDF"}</a>}{g.card && <a className="btn secondary" href={g.card} download>{ur ? "شیئر کارڈ ڈاؤن لوڈ کریں" : "Download the share card"}</a>}</p>}
          {g.faq && <details style={{ margin: ".7rem 0 0" }}><summary style={{ cursor: "pointer", fontWeight: 700 }}>{ur ? "اکثر پوچھے جانے والے سوالات" : "Frequently asked questions"}</summary>{g.faq.map((f) => <div key={f[l][0]} style={{ margin: ".5rem 0" }}><strong>{f[l][0]}</strong><div>{f[l][1]}</div></div>)}</details>}
          {g.note && <p style={{ margin: ".5rem 0 0", color: "#555" }}>{g.note[l]}</p>}
          <p style={{ margin: ".6rem 0 0", fontSize: ".85rem" }}>{ur ? "ماخذ: " : "Sources: "}{g.sources.map(([n, u], i) => <span key={u}>{i ? " · " : ""}<a href={u} target="_blank" rel="noopener noreferrer">{n}</a></span>)}</p>
        </section>
        ))}
        </div>
      ))}
      <p className="hint">{ur ? "اگر کوئی نمبر بدل گیا ہو تو ہمیں بتائیں، ہم فوراً درست کریں گے۔" : "If a number has changed, tell us and we will correct it straight away."}</p>
    </div>
  );
}
