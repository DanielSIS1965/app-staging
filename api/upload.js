// Sube una imagen de un piso al almacén Blob (una por llamada, para no pasar del límite de tamaño).
import { put } from "@vercel/blob";
import { checkAdmin, checkBlob, validId } from "./_auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Usa POST" });
  if (!checkAdmin(req, res) || !checkBlob(res)) return;
  const { id, name, data } = req.body || {};
  if (!validId(id)) return res.status(400).json({ error: "Id de piso no válido" });
  if (!/^[a-z0-9-]{1,60}$/.test(String(name || ""))) return res.status(400).json({ error: "Nombre de imagen no válido" });
  if (!data) return res.status(400).json({ error: "Falta la imagen" });
  try {
    const blob = await put(`pisos/${id}/${name}.jpg`, Buffer.from(data, "base64"), {
      access: "public", contentType: "image/jpeg", allowOverwrite: true, addRandomSuffix: false,
    });
    res.status(200).json({ url: blob.url });
  } catch (e) {
    res.status(500).json({ error: "No se pudo guardar la imagen: " + e.message });
  }
}
