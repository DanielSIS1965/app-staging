import { checkAdmin } from "./_auth.js";
// Función de servidor (Vercel): recibe la foto y el estilo, llama a Gemini y devuelve la imagen amueblada.
// La clave GEMINI_API_KEY se guarda en Vercel (Settings > Environment Variables), nunca en la página.

// Los estilos solo describen materiales y colores: los muebles los decide el tipo de estancia.
const STYLES = {
  nordico: "Scandinavian / Nordic look: light oak wood, white and beige textiles, simple lines, wool, plants, soft natural light",
  moderno: "Modern contemporary look: clean lines, neutral grey, white and black palette, sleek minimal pieces",
  calido: "Warm cosy look: earthy terracotta and caramel tones, walnut and rattan, soft textiles, warm lighting",
  mediterraneo: "Mediterranean look: whites and sea blues, natural linen, terracotta, rattan, olive plants, airy feel",
  clasico: "Classic elegant look: dark wood, tufted upholstery, brass details, patterned textiles, refined decor",
  industrial: "Industrial look: black metal, reclaimed wood, leather, Edison bulbs, concrete-tone accents",
};

// Cada estancia: nombre en inglés, qué muebles SÍ y qué muebles NO
const ROOMS = {
  salon: ["living room", "a sofa, armchair, coffee table, TV unit or sideboard, rug, floor lamp, plants, wall art", "beds"],
  dormitorio: ["master bedroom", "a double bed with headboard, bedding and pillows, two bedside tables with lamps, a dresser or wardrobe, rug, curtains", "sofas, coffee tables, dining tables, TV units"],
  invitados: ["guest bedroom", "a double or single bed with simple neat bedding, one or two bedside tables with lamps, a small chair, a luggage bench or compact wardrobe, rug", "sofas, coffee tables, dining tables, TV units, toys"],
  infantil: ["child's bedroom", "a single bed with colourful bedding, small desk and chair, toy storage, shelves, playful rug", "sofas, double beds, dining tables"],
  comedor: ["dining room", "a dining table with chairs, pendant lamp above the table, sideboard, rug, wall art", "beds, sofas"],
  cocina: ["kitchen", "bar stools or a small dining table, decor on the counters (fruit bowl, plants, small appliances), towels, pendant lights if appropriate. Keep the existing cabinets and appliances", "sofas, beds, rugs in the middle of the floor"],
  despacho: ["home office", "a desk, ergonomic chair, shelves with books, desk lamp, plants", "beds, sofas"],
  bano: ["bathroom", "towels, bath mat, plants, toiletries, mirror decor, small stool. Keep existing sanitary fittings", "sofas, beds, dining tables, armchairs, large furniture"],
  pasillo: ["hallway / corridor", "a narrow console table, wall art, a mirror, a runner rug, a small plant or coat rack. Keep it clear to walk through", "sofas, beds, dining or coffee tables, armchairs, large furniture"],
  recibidor: ["entrance hall", "a console table or shoe cabinet, mirror, coat rack, small bench, plant, runner rug", "sofas, beds, dining tables"],
  terraza: ["terrace / balcony", "outdoor chairs or lounge set, small outdoor table, potted plants, outdoor rug, string lights", "indoor sofas, beds, indoor rugs"],
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
  if (!checkAdmin(req, res)) return;

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "Falta la clave GEMINI_API_KEY en Vercel" });

  const { image, mimeType = "image/jpeg", style = "nordico", room = "salon", extra = "" } = req.body || {};
  if (!image) return res.status(400).json({ error: "No llega ninguna foto" });
  if (!STYLES[style]) return res.status(400).json({ error: "Estilo no válido" });

  const [roomEn, items, avoid] = ROOMS[room] || ROOMS.salon;
  const prompt = [
    `This photo shows an empty ${roomEn.toUpperCase()}. Virtually stage it as a ${roomEn} for a real-estate listing.`,
    `Add ONLY furniture and decor that belong in a ${roomEn}: ${items}.`,
    `Do NOT add ${avoid}. It must be clearly recognisable as a ${roomEn}.`,
    `Decoration style: ${STYLES[style]}.`,
    "Keep EXACTLY the same walls, windows, doors, floor, ceiling, camera angle, perspective and lighting direction.",
    "Do not change the architecture, room size, views or fixed elements.",
    "Furniture must sit naturally on the floor with realistic scale and shadows. Photorealistic, high quality.",
    extra ? `Additional request: ${String(extra).slice(0, 300)}` : "",
  ].join(" ");

  let model = process.env.GEMINI_MODEL || "gemini-2.5-flash-image";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  try {
    const call = (m) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: image } }] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }),
    });
    let r = await call(model);
    let data = await r.json();
    const sug = !r.ok && /no longer available|not found|deprecated/i.test(data?.error?.message || "") && (data.error.message.match(/use models\/([\w.-]+image[\w.-]*)/) || [])[1];
    if (sug && sug !== model) { r = await call(sug); data = await r.json(); }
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
