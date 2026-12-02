import { reelsBucket } from "@/lib/r2";

export const runtime = "nodejs";

export async function GET(_req, { params }) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return new Response("not found", { status: 404 });
  const b = await reelsBucket();
  const o = b && (await b.get(`ai/${id}.jpg`));
  if (!o) return new Response("not found", { status: 404 });
  return new Response(o.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" } });
}
