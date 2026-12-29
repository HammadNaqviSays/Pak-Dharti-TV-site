// Read-only: fetches public pages of the live site and prints the SEO basics of each (status, title, description, canonical, robots, hreflang, structured-data types, H1 count).
const B = "https://www.pakdhartitv.com";
const get = async (p) => { const r = await fetch(B + p, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }, redirect: "manual" }); return { r, t: await r.text() }; };
const one = (t, re) => (t.match(re) || [])[1]?.replace(/\s+/g, " ").slice(0, 110) || "-";
const sm = await get("/sitemap.xml");
const urls = [...sm.t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(B, ""));
const news = urls.filter((u) => u.includes("/news/"));
console.log(`::notice title=sitemap::status ${sm.r.status}, ${urls.length} urls, ${news.length} article urls, hreflang links ${(sm.t.match(/hreflang=/g) || []).length}`);
const nm = await get("/news-sitemap.xml");
console.log(`::notice title=news-sitemap::status ${nm.r.status}, ${(nm.t.match(/<url>/g) || []).length} urls`);
const rb = await get("/robots.txt");
console.log(`::notice title=robots::status ${rb.r.status}, sitemap lines ${(rb.t.match(/Sitemap:/gi) || []).length}, disallow /admin ${/Disallow: \/admin/.test(rb.t)}`);
const sample = ["/", "/en", "/ur", "/de", "/ur/petrol-price", "/en/petrol-price", "/ur/today", "/en/team", news[0], news[Math.floor(news.length / 2)], news[news.length - 1], "/ur/news/does-not-exist-xyz"].filter(Boolean);
let ix = 0;
for (const p of sample) {
  ix++;
  try {
    const { r, t } = await get(p);
    const ld = [...t.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1]);
    const robots = one(t, /<meta name="robots" content="([^"]+)"/);
    console.log(`::notice title=page ${ix}::${p.slice(0, 70)} | HTTP ${r.status}${r.headers.get("location") ? " -> " + r.headers.get("location") : ""} | title: ${one(t, /<title>([^<]*)<\/title>/)} | desc: ${one(t, /<meta name="description" content="([^"]*)"/).slice(0, 60)} | canonical: ${one(t, /<link rel="canonical" href="([^"]+)"/)} | robots: ${robots} | hreflang ${(t.match(/hreflang=/g) || []).length} | h1 ${(t.match(/<h1[ >]/g) || []).length} | ld: ${[...new Set(ld)].join(",") || "-"} | og:image ${/og:image/.test(t)}`);
  } catch (e) { console.log(`::notice title=${p}::ERROR ${e.message}`); }
}
