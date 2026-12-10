// Vídeo con IA de una estancia (Gemini Omni Flash): recibe la foto amueblada y devuelve un clip MP4 guardado en Blob.
// Coste orientativo: ~0,07 $ por segundo a 720p (8 s ≈ 0,56 $). Modelo configurable con GEMINI_VIDEO_MODEL.
import { put } from "@vercel/blob";
import crypto from "crypto";
import { checkAdmin, checkBlob, validId } from "./_auth.js";

export const config = { maxDuration: 300 };

const ROOMS_EN = { salon: "living room", dormitorio: "bedroom", invitados: "guest bedroom", infantil: "child's bedroom", comedor: "dining room", cocina: "kitchen", despacho: "home office", bano: "bathroom", pasillo: "hallway", recibidor: "entrance hall", terraza: "terrace" };

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
  if (!checkAdmin(req, res) || !checkBlob(res)) return;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "Falta la clave GEMINI_API_KEY en Vercel" });

  const { image, room, pisoId } = req.body || {};
  if (!image) return res.status(400).json({ error: "Falta la imagen" });
  const id = validId(pisoId) ? pisoId : "borrador";
  const roomEn = ROOMS_EN[room] || "room";

  const prompt = `Realistic real-estate video tour of this furnished ${roomEn}, 8 seconds. `
    + "Smooth, slow cinematic camera: a gentle dolly forward with a slight pan, as if a person walks into the room at eye level. "
    + "The first frame must be exactly this photo. Keep the room EXACTLY as in the photo: same walls, windows, doors, floor, furniture, layout and lighting. "
    + "Do not add or remove objects, no people, no text, no logos. Natural daylight, steady camera, photorealistic.";

  const model = process.env.GEMINI_VIDEO_MODEL || "gemini-omni-1.1-flash";
  const call = (withFormat) => fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      model,
      input: [{ type: "image", data: image, mime_type: "image/jpeg" }, { type: "text", text: prompt }],
      generation_config: { video_config: { task: "image_to_video" } },
      ...(withFormat ? { response_format: { type: "video", aspect_ratio: "16:9", resolution: "720p" } } : {}),
    }),
  });

  try {
    let r = await call(true);
    let data = await r.json().catch(() => ({}));
    if (r.status === 400 && /response_format|aspect|resolution/i.test(JSON.stringify(data))) { r = await call(false); data = await r.json().catch(() => ({})); }
    if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || "Error de Gemini (vídeo)" });

    // Busca el vídeo en la respuesta (base64 o URI)
    let video = null;
    const walk = (o) => { if (!o || typeof o !== "object" || video) return; if (o.type === "video" && (o.data || o.uri)) { video = o; return; } for (const v of Object.values(o)) walk(v); };
    walk(data.steps || data);
    if (!video) return res.status(502).json({ error: "Gemini no devolvió vídeo" });

    let buf;
    if (video.data) buf = Buffer.from(video.data, "base64");
    else {
      const u = video.uri.startsWith("http") ? video.uri : `https://generativelanguage.googleapis.com/v1beta/${video.uri.replace(/^\/+/, "")}:download?alt=media`;
      const d = await fetch(u, { headers: { "x-goog-api-key": key }, redirect: "follow" });
      if (!d.ok) return res.status(502).json({ error: "No se pudo descargar el vídeo de Gemini" });
      buf = Buffer.from(await d.arrayBuffer());
    }
    const blob = await put(`pisos/${id}/clip-${room || "x"}-${crypto.randomBytes(4).toString("hex")}.mp4`, buf, { access: "public", contentType: video.mime_type || "video/mp4", addRandomSuffix: false });
    return res.status(200).json({ url: blob.url });
  } catch (e) {
    return res.status(500).json({ error: "Fallo al generar el vídeo: " + e.message });
  }
}
