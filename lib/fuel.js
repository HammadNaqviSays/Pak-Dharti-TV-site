// Petrol and diesel prices in Pakistan. OGRA announces new prices every working day (Friday's hold over the
// weekend). There is no free official feed, so the prices are read from the news: our RSS feeds plus a
// business-news feed that reports each daily notification. The AI pulls out the per-litre prices, which must
// be stated in the item itself. Checked at most every 2 hours.
import { connectDB } from "./db";
import { Setting, SourceItem } from "@/models";
import { callAI, parseJSON } from "./ai";

const RE = /(petrol|diesel|hsd|fuel price|pol price|petroleum price|پیٹرول|ڈیزل|پٹرول)/i;
const ok = (n) => typeof n === "number" && n > 150 && n < 900;

// Prices are shown on the site and on the cards ONLY after at least two different news organisations reported the same
// petrol and diesel price for the same notification (value.confirmed). Anything else is not published.
export async function getFuel() {
  try {
    await connectDB();
    const s = await Setting.findOne({ key: "fuel" }).lean();
    return s?.value?.petrol && s.value.confirmed ? s.value : null;
  } catch { return null; }
}

export async function updateFuelFromNews({ force = false } = {}) {
  await connectDB();
  const cur = (await Setting.findOne({ key: "fuel" }).lean())?.value || {};
  if (!force && cur.checkedAt && Date.now() - new Date(cur.checkedAt).getTime() < 2 * 3600e3) return cur;

  const since = new Date(Date.now() - 5 * 86400e3);
  let extra = [];
  try {
    const Parser = (await import("rss-parser")).default;
    const feed = await new Parser({ timeout: 8000, headers: { "User-Agent": "Mozilla/5.0 (compatible; PakDhartiTV/1.0)" } }).parseURL("https://pkrevenue.com/feed/");
    extra = (feed.items || []).slice(0, 30).map((i) => ({ title: i.title, snippet: (i.contentSnippet || "").slice(0, 600), sourceName: "PkRevenue", url: i.link, publishedAt: new Date(i.isoDate || i.pubDate || Date.now()) }));
  } catch {}
  const items = [...extra, ...(await SourceItem.find({ publishedAt: { $gte: since } }, { title: 1, snippet: 1, sourceName: 1, url: 1, publishedAt: 1 })
    .sort({ publishedAt: -1 }).limit(400).lean())].filter((i) => RE.test(`${i.title} ${i.snippet}`) && new Date(i.publishedAt) >= since)
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt)).slice(0, 14);

  const value = { ...cur, checkedAt: new Date() };
  if (items.length >= 2) {
    try {
      const list = items.map((i, n) => `[${n}] ${i.sourceName} (${new Date(i.publishedAt).toISOString().slice(0, 10)}): ${i.title}. ${i.snippet || ""}`).join("\n");
      const r = await callAI({
        system: "You extract official fuel prices for Pakistan from news text. Reply with JSON only. Never guess: use only numbers written in the text.",
        prompt: `News items:\n${list}\n\nFor EACH item that announces the official per-litre price of petrol and high-speed diesel in Pakistan (in rupees) for a specific day, give one entry. Return {"items":[{"item":<index>,"petrol":<number or null>,"diesel":<number or null>,"effective":"<YYYY-MM-DD or null>"}]}. Only an official notification or announcement of the price counts. IGNORE year reviews and summaries, record highs or peaks ("reached", "peak", "highest"), comparisons with earlier months, forecasts, opinions and interviews. Use only numbers written in the item. If an item only says prices are unchanged and does not give the numbers, leave it out.`,
        maxTokens: 700,
      });
      const j = parseJSON(r?.text || "") || {};
      const rows = (Array.isArray(j.items) ? j.items : []).map((e) => ({ ...e, src: items[e.item] })).filter((e) => e.src && ok(e.petrol) && ok(e.diesel));
      // group by the exact pair of prices; a pair is confirmed when at least two DIFFERENT news organisations gave it
      const groups = new Map();
      for (const e of rows) {
        const k = `${e.petrol}|${e.diesel}`;
        const g = groups.get(k) || { petrol: e.petrol, diesel: e.diesel, names: new Set(), newest: null, effective: null };
        g.names.add(String(e.src.sourceName || e.src.url));
        if (!g.newest || new Date(e.src.publishedAt) > new Date(g.newest.publishedAt)) { g.newest = e.src; g.effective = e.effective || g.effective; }
        groups.set(k, g);
      }
      const confirmed = [...groups.values()].filter((g) => g.names.size >= 2).sort((a, b) => new Date(b.newest.publishedAt) - new Date(a.newest.publishedAt))[0];
      if (confirmed) {
        Object.assign(value, {
          petrol: confirmed.petrol, diesel: confirmed.diesel, effective: confirmed.effective || cur.effective || null,
          source: [...confirmed.names].slice(0, 3).join(" + "), url: confirmed.newest.url, sourceAt: confirmed.newest.publishedAt,
          confirmed: true, confirmedAt: new Date(),
        });
      }
    } catch {}
  }
  await Setting.findOneAndUpdate({ key: "fuel" }, { value }, { upsert: true });
  return value;
}
