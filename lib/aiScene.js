// An AI illustration made for ONE story, used on news cards when no vetted library person fits.
// Stored in R2 (key ai/<articleId>.jpg), served by /api/aiscene/<id>, remembered per story so it is paid for once.
import { reelsBucket } from "./r2";
import { Setting } from "@/models";
import { callAI, parseJSON } from "./ai";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.pakdhartitv.com").replace(/\/$/, "");
export const AI_CREDIT = "AI illustration · Pak Dharti TV";
let LAST_ERR = "";
export const lastAiSceneError = () => LAST_ERR;

const RULES = " REQUIREMENTS: 1) Show the specific place, objects, vehicles and situation this story is about (be concrete: the real kind of location, the real kind of things named), nothing generic and nothing unrelated. 2) Realistic, sharp, high-definition editorial news photograph, natural light, a calm professional composition with the main subject clearly visible and nothing important at the very bottom edge. 3) No writing anywhere: no text, letters, numbers, captions, logos or watermarks; building name boards, signs, banners, placards, vehicle plates and screens are blank or plain (never a name, never letters). 4) Nobody may look like a real, known person (no politician, judge, celebrity or athlete look-alike); people, if any, are ordinary unnamed individuals seen from a distance or from behind. Never show any portrait, photograph, poster, painting, ID card or screen that contains a face; documents and folders are plain with nothing printed on them. 5) No children, no injured or dead people, no blood, no weapons pointed at anyone: for a violent event show the place and the aftermath (cordon, emergency vehicles, damaged objects), not victims. Pakistani setting unless the story is clearly elsewhere.";

export function briefFor(a) {
  const en = a.translations?.en || {};
  const t = String(en.title || "").replace(/\s+/g, " ").trim();
  const s = String(en.summary || "").replace(/\s+/g, " ").trim().slice(0, 320);
  return t ? `News story: ${t}.${s ? " Details: " + s : ""}` : "";
}

/** A second pair of eyes: the picture is rejected when it shows readable writing, a portrait / look-alike of a real person, or does not fit the story. null = could not check. */
async function checkPicture(buf, brief) {
  try {
    const { text } = await callAI({
      system: "You are a strict picture editor for a news site. Reply with JSON only.",
      prompt: `STORY: ${brief}\n\nLook at the picture and answer {"readable_text": true if ANY readable letters, words or numbers are visible anywhere (signs, name boards, banners, screens, papers), "face_picture": true if there is a portrait, photo, poster or ID of a face inside the scene or anyone who looks like a famous real person, "violence": true if injury, blood or a dead person is visible, "fits_story": a number 1-10 for how specifically this picture shows what the story is about, "problem": "one short phrase, or empty"}`,
      images: [{ data: buf.toString("base64"), mime: "image/jpeg" }], maxTokens: 300,
      prefer: ["gemini-3-flash-preview", "gemini-2.5-flash"],
    });
    const j = parseJSON(text);
    if (!j) return null;
    const bad = j.readable_text === true || j.face_picture === true || j.violence === true || Number(j.fits_story) < 6;
    return { ok: !bad, problem: String(j.problem || (j.readable_text ? "readable writing" : j.face_picture ? "face picture" : j.violence ? "violence" : "weak fit")).slice(0, 80) };
  } catch { return null; }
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
    const mk = (fix) => JSON.stringify({ model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.5-flare", prompt: "Make one picture for this news story. " + brief + RULES + fix, size: "1024x1536", quality: process.env.OPENAI_CARD_QUALITY || "medium", output_format: "jpeg", n: 1 });
    let fix = "";
    const t0 = Date.now();
    for (let i = 0; i < 3; i++) {
      if (i && Date.now() - t0 > 55000) break;   // a card must not wait for ever
      try {
        const r = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: mk(fix), signal: AbortSignal.timeout(timeoutMs) });
        if (!r.ok) { const e = await r.json().catch(() => ({})); LAST_ERR = `HTTP ${r.status} ${e?.error?.code || ""}`.trim(); if ([400, 401, 402].includes(r.status)) return null; continue; }
        const j = await r.json();
        const b64 = j?.data?.[0]?.b64_json;
        if (!b64) { LAST_ERR = "empty answer"; continue; }
        const buf = Buffer.from(b64, "base64");
        if (buf.length < 2000 || buf[0] !== 0xff || buf[1] !== 0xd8) { LAST_ERR = "not a JPEG"; continue; }
        const qa = await checkPicture(buf, brief);
        if (qa && !qa.ok) { LAST_ERR = `rejected: ${qa.problem}`; fix = ` IMPORTANT FIX: the last attempt was rejected for "${qa.problem}". Avoid exactly that: no readable text anywhere, no face pictures, nothing violent, and show the story's own subject clearly.`; continue; }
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
