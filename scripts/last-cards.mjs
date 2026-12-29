// Read-only: saves the newest posted cards (rate cards and news cards) as image files so the editor can look at them.
import fs from "fs";
import mongoose from "mongoose";
import { Media } from "../models/index.js";
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || "pakdharti" });
fs.mkdirSync("out", { recursive: true });
const list = await Media.find({ credit: new RegExp(process.env.PATTERN || "^Auto (rate|social) card") }).sort({ _id: -1 }).limit(Number(process.env.N || 3)).select("credit type _id data").lean();
let i = 0;
for (const m of list) {
  const ext = m.type === "image/png" ? "png" : "jpg";
  const f = `out/${++i}.${ext}`;
  let buf = m.data ? (m.data.buffer ? Buffer.from(m.data.buffer) : Buffer.from(m.data)) : null;
  if (!buf?.length) { const r = await fetch(`https://www.pakdhartitv.com/api/media/${m._id}`); if (!r.ok) throw new Error(`media ${m._id}: HTTP ${r.status}`); buf = Buffer.from(await r.arrayBuffer()); }
  fs.writeFileSync(f, buf);
  console.log(`::notice title=card ${i}::${m.credit} | created ${m._id.getTimestamp().toISOString()} | ${f}`);
}
await mongoose.disconnect();
