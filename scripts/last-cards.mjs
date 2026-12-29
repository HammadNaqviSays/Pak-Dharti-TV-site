// Read-only: saves the newest posted cards (rate cards and news cards) as image files so the editor can look at them.
import fs from "fs";
import mongoose from "mongoose";
import { Media } from "../models/index.js";
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || "pakdharti" });
fs.mkdirSync("out", { recursive: true });
const list = await Media.find({ credit: /^Auto (rate|social) card/ }).sort({ _id: -1 }).limit(Number(process.env.N || 3)).select("credit type _id data").lean();
let i = 0;
for (const m of list) {
  const ext = m.type === "image/png" ? "png" : "jpg";
  const f = `out/${++i}.${ext}`;
  fs.writeFileSync(f, m.data.buffer ? Buffer.from(m.data.buffer) : Buffer.from(m.data));
  console.log(`::notice title=card ${i}::${m.credit} | created ${m._id.getTimestamp().toISOString()} | ${f}`);
}
await mongoose.disconnect();
