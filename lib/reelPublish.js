// Posting one finished reel to one place (used by the buttons in Mission Control and by the timetable for scheduled reels).
import { Article, Reel } from "@/models";
import { callAI, parseJSON } from "./ai";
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
  if (source === "share") Object.assign(out, await youtubeTexts(reel, a, title));
  return out;
}

const BRAND_EN = "#PakDhartiTV", BRAND_UR = "#پاک_دھرتی_ٹی_وی";
const cleanTag = (x) => String(x || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 28);

/** English hashtags that fit THIS event (names, place, topic): the story's saved English tags, else one small AI answer, kept on the reel. */
async function englishTags(reel, a) {
  if (reel.ytTags?.length) return reel.ytTags;
  let tags = (a?.socialTags?.en || []).map(cleanTag).filter((x) => x.length > 2);
  if (tags.length < 4) {
    try {
      const t = a?.translations?.en?.title || "", u = reel.title || "", body = (reel.scenes || []).map((x) => x.text).join(" ").slice(0, 900);
      const { text } = await Promise.race([callAI({ system: "You write YouTube hashtags for a Pakistani news channel. Reply with JSON only.", maxTokens: 300,
        prompt: `Story title: ${t || u}\nReel words (Urdu): ${body}\n\nGive 8 English hashtag words (no # sign, CamelCase, no spaces, letters and digits only), the MOST SPECIFIC to this exact event: the names of the people, party or institution, the place, and the topic. Never generic words such as News, Breaking, Viral, Trending. Order them from most to least specific. JSON: {"tags":["..."]}` }), new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 12000))]);   // never keep the button waiting more than 12 s
      const j = parseJSON(text);
      tags = [...tags, ...(j?.tags || []).map(cleanTag)].filter((x) => x.length > 2);
    } catch { /* the story's own tags (if any) are used */ }
  }
  tags = [...new Set(tags.filter((x) => x.toLowerCase() !== "pakdhartitv"))].slice(0, 10);
  if (tags.length) { try { await Reel.updateOne({ _id: reel._id }, { $set: { ytTags: tags } }); } catch { /* not important */ } }
  return tags;
}

/** YouTube: (1) title + hashtags under 100 characters (the title stays as it is), (2) title on top, English tags below. Both end with the two Pak Dharti TV tags. */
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
