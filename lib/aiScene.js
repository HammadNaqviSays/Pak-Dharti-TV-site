// An AI illustration made for ONE story, used on news cards when no vetted library person fits.
// Stored in R2 (key ai/<articleId>.jpg), served by /api/aiscene/<id>, remembered per story so it is paid for once.
import { reelsBucket } from "./r2";
import { Setting } from "@/models";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.pakdhartitv.com").replace(/\/$/, "");
export const AI_CREDIT = "AI illustration · Pak Dharti TV";
let LAST_ERR = "";
export const lastAiSceneError = () => LAST_ERR;

const RULES = " REQUIREMENTS: 1) Show the specific place, objects, vehicles and situation this story is about (be concrete: the real kind of location, the real kind of things named), nothing generic and nothing unrelated. 2) Realistic, sharp, high-definition editorial news photograph, natural light, a calm professional composition with the main subject clearly visible and nothing important at the very bottom edge. 3) No writing anywhere: no text, letters, numbers, captions, logos or watermarks (blank signs and blank screens only). 4) Nobody may look like a real, known person (no politician, judge, celebrity or athlete look-alike); people, if any, are ordinary unnamed individuals seen from a distance or from behind. 5) No children, no injured or dead people, no blood, no weapons pointed at anyone: for a violent event show the place and the aftermath (cordon, emergency vehicles, damaged objects), not victims. Pakistani setting unless the story is clearly elsewhere.";

export function briefFor(a) {
  const en = a.translations?.en || {};
  const t = String(en.title || "").replace(/\s+/g, " ").trim();
  const s = String(en.summary || "").replace(/\s+/g, " ").trim().slice(0, 320);
  return t ? `News story: ${t}.${s ? " Details: " + s : ""}` : "";
}

/** Picture for a story: { url, credit, license, ai: true } or null. Never throws. */
export async function aiSceneFor(a, { redo = false, timeoutMs = 40000 } = {}) {
  try {
    const key = process.env.OPENAI_API_KEY;
    const id = String(a._id);
    const cache = (await Setting.findOne({ key: "scene-ai" }).lean())?.value || {};
    if (!redo && cache[id]) return { url: cache[id], credit: AI_CREDIT, license: "", ai: true };
    const brief = briefFor(a);
    const bucket = await reelsBucket();
    if (!key || !brief || !bucket) { LAST_ERR = !key ? "no key" : !bucket ? "no storage" : "no brief"; return null; }
    const body = JSON.stringify({ model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.5-flare", prompt: "Make one picture for this news story. " + brief + RULES, size: "1024x1536", quality: process.env.OPENAI_CARD_QUALITY || "medium", output_format: "jpeg", n: 1 });
    for (let i = 0; i < 2; i++) {
      try {
        const r = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body, signal: AbortSignal.timeout(timeoutMs) });
        if (!r.ok) { const e = await r.json().catch(() => ({})); LAST_ERR = `HTTP ${r.status} ${e?.error?.code || ""}`.trim(); if ([400, 401, 402].includes(r.status)) return null; continue; }
        const j = await r.json();
        const b64 = j?.data?.[0]?.b64_json;
        if (!b64) { LAST_ERR = "empty answer"; continue; }
        const buf = Buffer.from(b64, "base64");
        if (buf.length < 2000 || buf[0] !== 0xff || buf[1] !== 0xd8) { LAST_ERR = "not a JPEG"; continue; }
        await bucket.put(`ai/${id}.jpg`, new Uint8Array(buf));
        const url = `${SITE}/api/aiscene/${id}${redo ? `?v=${Date.now().toString(36)}` : ""}`;
        await Setting.updateOne({ key: "scene-ai" }, { $set: { [`value.${id}`]: url } }, { upsert: true });
        LAST_ERR = "";
        return { url, credit: AI_CREDIT, license: "", ai: true };
      } catch (e) { LAST_ERR = String(e?.name || e).slice(0, 60); }
    }
  } catch (e) { LAST_ERR = String(e?.message || e).slice(0, 80); }
  return null;
}
