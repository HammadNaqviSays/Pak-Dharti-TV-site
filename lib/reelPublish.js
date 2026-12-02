// Posting one finished reel to one place (used by the buttons in Mission Control and by the timetable for scheduled reels).
import { Article } from "@/models";
import { shareTags } from "./caption";
import { SITE } from "./site";
import { reelsBucket } from "./r2";
import { facebookReel, instagramReel, threadsVideo, blueskyVideo, videoUrlOf, keysPresent } from "./reelPost";

export const PLATFORMS = { facebook: "Facebook", instagram: "Instagram", threads: "Threads", bluesky: "Bluesky" };

/** Title, caption, hashtags and the story link of one reel, as it will be posted. */
export async function reelTexts(reel, source = "reel") {
  const a = await Article.findOne({ slug: reel.slug }).lean();
  const tags = a ? await shareTags(a, "ur") : "#پاک_دھرتی_ٹی_وی";
  const url = `${SITE.url}/ur/news/${reel.slug}?utm_source=${source}&utm_medium=reel`;
  const title = (reel.title || "").trim(), caption = (reel.caption || "").trim();
  const out = { title, caption, tags, url, text: `${title}${caption ? `\n\n${caption}` : ""}\n\n${url}\n\n${tags}` };
  return out;
}

const BRAND_EN = "#PakDhartiTV", BRAND_UR = "#پاک_دھرتی_ٹی_وی";
const cleanTag = (x) => String(x || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 28);

/** English hashtags that fit THIS event, made at once from what the reel and the story already hold (no waiting, no AI call):
 *  the people named in the scenes, the story's English tags, the topic words of the pictures, the section. */
async function englishTags(reel, a) {
  const camel = (x) => String(x || "").replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  const ascii = (x) => /^[\x20-\x7E]+$/.test(String(x || ""));
  const names = [...new Set((reel.scenes || []).map((x) => x.who).filter(Boolean))].map(camel);
  const saved = (a?.socialTags?.en || []).map(cleanTag);
  const own = (a?.tags || []).filter(ascii).map(camel);
  const topics = [...new Set((reel.scenes || []).map((x) => x.kw).filter(ascii))].map(camel).filter((x) => x.length > 4);
  const SEC = { pakistan: "Pakistan", politics: "PakistanPolitics", world: "WorldNews", economy: "PakistanEconomy", sports: "Sports", disaster: "Pakistan", entertainment: "Showbiz" };
  const all = [...names, ...saved, ...own, ...topics.slice(0, 3), SEC[a?.category] || "Pakistan", "Pakistan"];
  return [...new Set(all.map(cleanTag).filter((x) => x.length > 2 && x.toLowerCase() !== "pakdhartitv"))].slice(0, 10);
}

/** YouTube: (1) title + hashtags under 100 characters (the title stays as it is), (2) title on top, English tags below. Both end with the two Pak Dharti TV tags. */
export async function youtubeTextsFor(reel) {
  const a = await Article.findOne({ slug: reel.slug }).lean();
  return youtubeTexts(reel, a, (reel.title || "").trim());
}
async function youtubeTexts(reel, a, title) {
  const en = await englishTags(reel, a);
  const brand = `${BRAND_EN} ${BRAND_UR}`;
  let yt = `${title} ${brand}`;
  if (yt.length > 99) yt = `${title} ${BRAND_EN}`;
  if (yt.length > 99) yt = title;
  for (const t of en) { const next = yt.replace(` ${BRAND_EN}`, ` #${t} ${BRAND_EN}`); if (next !== yt && next.length <= 99) yt = next; else if (!yt.includes(` ${BRAND_EN}`) && `${yt} #${t}`.length <= 99) yt = `${yt} #${t}`; }
  return { yt, ytLen: yt.length, titleTags: `${title}\n\n${[...en.map((t) => `#${t}`), BRAND_EN, BRAND_UR].join(" ")}` };
}

/** Posts the reel (a mongoose document) to one platform and records it. Returns { ok, msg }. Never posts twice to the same place. */
export async function postReelTo(reel, platform) {
  const name = PLATFORMS[platform];
  if (!name) return { ok: false, msg: "Unknown place" };
  if (!["ready", "approved", "posted"].includes(reel.status)) return { ok: false, msg: "The reel is not ready yet" };
  if (reel.posts?.[platform]?.at) return { ok: false, msg: `Already published on ${name}` };
  const b = await reelsBucket();
  const hasWeb = !!(b && await b.head(`${reel._id}/web.mp4`));
  const videoUrl = videoUrlOf(String(reel._id), hasWeb);
  const t = await reelTexts(reel, platform);
  try {
    let ref;
    if (platform === "facebook") ref = await facebookReel({ videoUrl, text: t.text });
    else if (platform === "instagram") ref = await instagramReel({ videoUrl, text: t.text });
    else if (platform === "threads") ref = await threadsVideo({ videoUrl, text: t.text });
    else ref = await blueskyVideo({ videoUrl, text: t.text, title: t.title, url: `${SITE.url}/ur/news/${reel.slug}`, tags: t.tags });
    reel.set(`posts.${platform}`, { at: new Date(), ref: String(ref || "ok") });
    reel.markModified("posts");
    if (reel.status !== "posted") { reel.status = "posted"; reel.postedAt = new Date(); }
    await reel.save();
    return { ok: true, msg: `✅ Published on ${name}` };
  } catch (e) { return { ok: false, msg: `❌ ${name}: ${String(e.message).slice(0, 160)}` }; }
}
export { keysPresent };
