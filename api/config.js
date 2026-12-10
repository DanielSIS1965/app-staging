// Datos de la empresa: logo, nombre, Google Maps y datos legales.
// GET: público (lo usan las páginas de los pisos). POST: solo con contraseña.
import { put, list } from "@vercel/blob";
import crypto from "crypto";
import { checkAdmin, checkBlob } from "./_auth.js";

const FIELDS = ["nombre", "logo", "direccion", "maps", "telefono", "email", "titular", "nif", "domicilio", "emailLegal", "registro"];
const PATH = "config/empresa.json";

export async function readConfig() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return {};
  const { blobs } = await list({ prefix: PATH, limit: 1 });
  if (!blobs.length) return {};
  try { return await (await fetch(blobs[0].url + "?t=" + Date.now(), { cache: "no-store" })).json(); } catch { return {}; }
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const c = await readConfig();
      res.setHeader("Cache-Control", "public, max-age=0, s-maxage=30");
      return res.status(200).json(c);
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
    if (!checkAdmin(req, res) || !checkBlob(res)) return;
    const b = req.body || {};

    if (b.action === "logo") {
      const types = { "image/png": "png", "image/jpeg": "jpg", "image/svg+xml": "svg", "image/webp": "webp" };
      const ext = types[b.mime];
      if (!ext || !b.data) return res.status(400).json({ error: "Formato de logo no válido (usa PNG, JPG, SVG o WEBP)" });
      const buf = Buffer.from(b.data, "base64");
      if (buf.length > 1.5 * 1024 * 1024) return res.status(400).json({ error: "El logo pesa demasiado (máx. 1,5 MB)" });
      if (ext === "svg" && /<script|on\w+\s*=|javascript:/i.test(buf.toString("utf8"))) return res.status(400).json({ error: "Ese SVG contiene código no permitido" });
      const blob = await put(`config/logo-${crypto.randomBytes(4).toString("hex")}.${ext}`, buf, { access: "public", contentType: b.mime, addRandomSuffix: false });
      return res.status(200).json({ url: blob.url });
    }

    const c = {};
    for (const f of FIELDS) c[f] = String(b.config?.[f] ?? "").slice(0, f === "maps" || f === "logo" ? 600 : 200).trim();
    if (c.maps && !/^https:\/\//.test(c.maps)) c.maps = "";
    if (c.logo && !/^https?:\/\//.test(c.logo)) c.logo = "";
    await put(PATH, JSON.stringify(c), { access: "public", contentType: "application/json", allowOverwrite: true, addRandomSuffix: false, cacheControlMaxAge: 60 });
    return res.status(200).json({ ok: true, config: c });
  } catch (e) {
    return res.status(500).json({ error: "Error del almacén: " + e.message });
  }
}
