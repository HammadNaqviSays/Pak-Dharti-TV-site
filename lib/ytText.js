// YouTube text for one reel, made on the spot from facts the page already has (no server call, no waiting). Pure functions: safe in the browser.
const BRAND_EN = "#PakDhartiTV", BRAND_UR = "#پاک_دھرتی_ٹی_وی";
const cleanTag = (x) => String(x || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 28);
const camel = (x) => String(x || "").replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
const ascii = (x) => /^[\x20-\x7E]+$/.test(String(x || ""));
const SEC = { pakistan: "Pakistan", politics: "PakistanPolitics", world: "WorldNews", economy: "PakistanEconomy", sports: "Sports", disaster: "Pakistan", entertainment: "Showbiz" };

/** facts = { title, who:[], kw:[], saved:[], tags:[], category } → { yt, ytLen, titleTags } */
export function youtubeText(f) {
  const title = String(f.title || "").trim();
  const names = [...new Set((f.who || []).filter(Boolean))].map(camel);
  const saved = (f.saved || []).map(cleanTag);
  const own = (f.tags || []).filter(ascii).map(camel);
  const topics = [...new Set((f.kw || []).filter(ascii))].map(camel).filter((x) => x.length > 4).slice(0, 3);
  const all = [...names, ...saved, ...own, ...topics, SEC[f.category] || "Pakistan", "Pakistan"];
  const en = [...new Set(all.map(cleanTag).filter((x) => x.length > 2 && x.toLowerCase() !== "pakdhartitv"))].slice(0, 10);
  let yt = `${title} ${BRAND_EN} ${BRAND_UR}`;
  if (yt.length > 99) yt = `${title} ${BRAND_EN}`;
  if (yt.length > 99) yt = title;
  for (const t of en) {
    const next = yt.includes(` ${BRAND_EN}`) ? yt.replace(` ${BRAND_EN}`, ` #${t} ${BRAND_EN}`) : `${yt} #${t}`;
    if (next.length <= 99) yt = next;
  }
  return { yt, ytLen: yt.length, titleTags: `${title}\n\n${[...en.map((t) => `#${t}`), BRAND_EN, BRAND_UR].join(" ")}` };
}
