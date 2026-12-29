// Read-only: prints the saved petrol/diesel record (where the numbers came from) and the newest fuel news items.
import mongoose from "mongoose";
import { Setting, SourceItem } from "../models/index.js";
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || "pakdharti" });
const f = (await Setting.findOne({ key: "fuel" }).lean())?.value || {};
console.log(`::notice title=fuel record::${JSON.stringify(f)}`);
const items = await SourceItem.find({ publishedAt: { $gte: new Date(Date.now() - 6 * 86400e3) }, title: /petrol|diesel|پیٹرول|ڈیزل|پٹرول/i }, { title: 1, sourceName: 1, url: 1, publishedAt: 1 }).sort({ publishedAt: -1 }).limit(12).lean();
items.forEach((i, n) => console.log(`::notice title=item ${n}::${i.publishedAt.toISOString().slice(0, 16)} | ${i.sourceName} | ${i.title} | ${i.url}`));
for (const k of ["ratepost:fuel"]) console.log(`::notice title=${k}::${JSON.stringify((await Setting.findOne({ key: k }).lean())?.value)}`);
await mongoose.disconnect();
