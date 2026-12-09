// Función de servidor (Vercel): recibe la foto y el estilo, llama a Gemini y devuelve la imagen amueblada.
// La clave GEMINI_API_KEY se guarda en Vercel (Settings > Environment Variables), nunca en la página.

const STYLES = {
  nordico: "Scandinavian / Nordic style: light oak wood, white and beige textiles, simple lines, wool throws, plants, soft natural light",
  moderno: "Modern contemporary style: clean lines, neutral grey and black palette, sleek low-profile furniture, minimal decor",
  calido: "Warm cosy style: earthy terracotta and caramel tones, soft rugs, rattan and walnut, warm lamps, cushions",
  mediterraneo: "Mediterranean style: whites and sea blues, natural linen, terracotta pots, rattan, olive plants, airy feel",
  clasico: "Classic elegant style: tufted upholstery, dark wood, moldings-friendly decor, brass lamps, patterned rug",
  industrial: "Industrial style: leather sofa, black metal and reclaimed wood, Edison bulbs, concrete-tone accents",
};

const ROOMS = {
  salon: "living room",
  dormitorio: "bedroom",
  comedor: "dining room",
  cocina: "kitchen",
  despacho: "home office",
  bano: "bathroom",
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "Falta la clave GEMINI_API_KEY en Vercel" });

  const { image, mimeType = "image/jpeg", style = "nordico", room = "salon", extra = "" } = req.body || {};
  if (!image) return res.status(400).json({ error: "No llega ninguna foto" });
  if (!STYLES[style]) return res.status(400).json({ error: "Estilo no válido" });

  const prompt = [
    `Virtually stage this empty ${ROOMS[room] || "room"} for a real-estate listing.`,
    `Furnish and decorate it in this style: ${STYLES[style]}.`,
    "Keep EXACTLY the same walls, windows, doors, floor, ceiling, camera angle, perspective and lighting direction.",
    "Do not change the architecture, room size, views or fixed elements. Only add furniture, rugs, lamps, plants and decor.",
    "Furniture must sit naturally on the floor with realistic scale and shadows. Photorealistic, high quality.",
    extra ? `Additional request: ${String(extra).slice(0, 300)}` : "",
  ].join(" ");

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-image";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: image } }] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      return res.status(r.status).json({ error: data?.error?.message || "Error de Gemini" });
    }
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const img = parts.map((p) => p.inlineData || p.inline_data).find((d) => d?.data);
    if (!img) {
      const txt = parts.map((p) => p.text).filter(Boolean).join(" ");
      return res.status(502).json({ error: "Gemini no devolvió imagen. " + (txt || "") });
    }
    return res.status(200).json({ image: img.data, mimeType: img.mimeType || img.mime_type || "image/png" });
  } catch (e) {
    return res.status(500).json({ error: "Fallo al llamar a Gemini: " + e.message });
  }
}

export const config = { api: { bodyParser: { sizeLimit: "4mb" } } };
