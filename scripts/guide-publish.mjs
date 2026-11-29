// One-off: put the checked guide entries on the site (published), with the quick-answers box. Safe to re-run: an entry that exists is only refreshed.
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { GUIDE, guideBody, guideFaq } from "../lib/guideData.js";
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || "pakdharti" });
const col = mongoose.connection.db.collection("articles");
const slugOf = (t) => `${t.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 70)}-${randomBytes(3).toString("hex")}`;
const keys = (process.env.KEYS || "").split(",").filter(Boolean);
for (const g of GUIDE.filter((x) => keys.includes(x.key))) {
  const tr = (l) => ({ title: g[l].title, summary: g[l].summary, body: guideBody(g, l), metaDescription: g[l].summary.slice(0, 155) });
  const tag = `guide:${g.key}`; const now = new Date();
  const ex = await col.findOne({ tags: tag }, { projection: { slug: 1, status: 1 } });
  if (ex) { await col.updateOne({ _id: ex._id }, { $set: { "translations.en": tr("en"), "translations.ur": tr("ur"), faq: guideFaq(g), updatedAt: now } }); console.log(`refreshed ${g.key} ${ex.slug} (${ex.status})`); continue; }
  const slug = slugOf(g.en.title);
  await col.insertOne({ slug, origin: "manual", contentType: "feature", category: "pakistan", translations: { en: tr("en"), ur: tr("ur") }, tags: [tag, ...g.tags],
    image: { url: "/images/categories/pakistan.svg", thumb: "/images/categories/pakistan.svg", alt: "", provider: "local" },
    sources: g.sources.map(([name, url]) => ({ name, url })), faq: guideFaq(g), status: "published", publishedAt: now, createdAt: now, updatedAt: now,
    disclosure: { aiGenerated: false, humanReviewed: true, reviewedBy: "Pak Dharti TV desk" } });
  console.log(`published ${g.key} https://www.pakdhartitv.com/en/news/${slug}`);
}
await mongoose.disconnect();
