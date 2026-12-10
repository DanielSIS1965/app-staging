// Parte pública: devuelve los datos de un piso publicado. No genera nada y no necesita contraseña.
import { list } from "@vercel/blob";
import { validId } from "./_auth.js";

export default async function handler(req, res) {
  const id = req.query?.id;
  if (!validId(id)) return res.status(404).json({ error: "Piso no encontrado" });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(500).json({ error: "Almacén no configurado" });
  try {
    const { blobs } = await list({ prefix: `pisos/${id}/piso.json`, limit: 1 });
    if (!blobs.length) return res.status(404).json({ error: "Este piso ya no está publicado" });
    const j = await (await fetch(blobs[0].url, { cache: "no-store" })).json();
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=30");
    res.status(200).json(j);
  } catch (e) {
    res.status(500).json({ error: "No se pudo cargar el piso" });
  }
}
