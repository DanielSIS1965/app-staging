import { checkAdmin } from "./_auth.js";
// Función de servidor (Vercel): redacta el anuncio del piso con Gemini (texto).
// Usa la misma clave GEMINI_API_KEY. Modelo de texto configurable con GEMINI_TEXT_MODEL.

const STYLE_NAMES = {
  nordico: "nórdico", moderno: "moderno", calido: "cálido",
  mediterraneo: "mediterráneo", clasico: "clásico", industrial: "industrial",
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
  if (!checkAdmin(req, res)) return;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "Falta la clave GEMINI_API_KEY en Vercel" });

  const b = req.body || {};
  const clean = (v, n = 200) => String(v ?? "").slice(0, n).trim();
  const datos = {
    operacion: clean(b.operacion, 20) || "venta",
    tipo: clean(b.tipo, 40) || "piso",
    ciudad: clean(b.ciudad, 80),
    zona: clean(b.zona, 80),
    metros: clean(b.metros, 10),
    habitaciones: clean(b.habitaciones, 5),
    banos: clean(b.banos, 5),
    precio: clean(b.precio, 20),
    extras: clean(b.extras, 400),
    estancias: Array.isArray(b.estancias) ? b.estancias.slice(0, 20).map((x) => clean(x, 30)).join(", ") : "",
    estilo: STYLE_NAMES[b.estilo] || "",
  };

  const prompt = `Eres un redactor inmobiliario experto en España. Escribe en español un anuncio atractivo y honesto para un portal inmobiliario (tipo Idealista o Fotocasa).

Datos del inmueble:
- Operación: ${datos.operacion}
- Tipo: ${datos.tipo}
- Ciudad: ${datos.ciudad || "no indicada"}${datos.zona ? `, zona ${datos.zona}` : ""}
- Superficie: ${datos.metros ? datos.metros + " m²" : "no indicada"}
- Habitaciones: ${datos.habitaciones || "no indicado"} · Baños: ${datos.banos || "no indicado"}
- Precio: ${datos.precio || "no indicado"}
- Extras: ${datos.extras || "ninguno indicado"}
- Estancias fotografiadas: ${datos.estancias || "no indicadas"}
- Estilo de la decoración virtual de las fotos: ${datos.estilo || "no indicado"}

Formato:
1. Un título llamativo de una línea (máximo 90 caracteres).
2. Un texto de 120 a 180 palabras, en párrafos cortos, que describa el inmueble y lo que se siente al vivir en él.
3. Una lista breve de características clave con guiones.
4. Al final, en una línea aparte, exactamente: "Imágenes amuebladas mediante recreación virtual (home staging virtual). El mobiliario es orientativo y no se incluye en la ${datos.operacion}."

Reglas: no inventes datos que no estén arriba (ni metros, ni precio, ni orientación, ni servicios). No uses emojis. No uses formato markdown con asteriscos.`;

  let model = process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash-lite";
  const call = (m) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
  });
  try {
    let r = await call(model);
    let data = await r.json();
    // Si Google retira el modelo y sugiere otro, se reintenta con el sugerido
    const sug = !r.ok && /no longer available|not found|deprecated/i.test(data?.error?.message || "") && (data.error.message.match(/use models\/([\w.-]+)/) || [])[1];
    if (sug && sug !== model) { model = sug; r = await call(model); data = await r.json(); }
    if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || "Error de Gemini" });
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
    if (!text) return res.status(502).json({ error: "Gemini no devolvió texto" });
    return res.status(200).json({ text });
  } catch (e) {
    return res.status(500).json({ error: "Fallo al llamar a Gemini: " + e.message });
  }
}
